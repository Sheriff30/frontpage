import { describe, expect, it } from 'vite-plus/test';

import { addressOf, dateOf, decode, feedsIn, isInside, parseFeed, plain } from '../../api/feed';

const NOW = Date.parse('2026-06-10T12:00:00Z');
const rss = (items: string, channel = '<title>A blog</title><link>https://a.dev/</link>') =>
  `<?xml version="1.0"?><rss version="2.0" xmlns:content="c" xmlns:dc="d"><channel>${channel}${items}</channel></rss>`;

describe('addresses it will read', () => {
  it('takes a bare name, and feed: links', () => {
    expect(addressOf('a.dev')?.href).toBe('https://a.dev/');
    expect(addressOf('feed://a.dev/rss')?.href).toBe('https://a.dev/rss');
    expect(addressOf('feed:https://a.dev/rss#x')?.href).toBe('https://a.dev/rss');
  });
  it('never looks inside a network', () => {
    const tricks = [
      'http://localhost/x',
      'http://127.0.0.1',
      'http://2130706433/',
      'http://0x7f.1/',
      'http://[::1]/',
      'http://[::ffff:10.0.0.1]/',
      'http://169.254.169.254/latest',
      'http://db.internal/',
      'file:///etc/passwd',
      'http://me:pw@a.dev/',
      'http://a.dev:22/',
    ];
    expect(tricks.map(addressOf)).toEqual(tricks.map(() => null));
    expect([isInside('172.20.1.1'), isInside('fd00::1'), isInside('8.8.8.8'), isInside('2606:4700::1')]).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('what feeds write', () => {
  it.each([
    ['Mon, 01 Jun 2026 10:30:00 GMT', '2026-06-01T10:30:00.000Z'],
    ['Mon, 01 Jun 2026 10:30:00 +0200', '2026-06-01T08:30:00.000Z'],
    ['Mon, 1 Jun 2026 10:30:00 CEST', '2026-06-01T08:30:00.000Z'],
    ['2026-06-01T10:30:00Z', '2026-06-01T10:30:00.000Z'],
    ['2026-06-01 10:30:00 Etc', '2026-06-01T10:30:00.000Z'],
    ['1st June 2026 10:30 GMT', '2026-06-01T10:30:00.000Z'],
    ['2030-01-01T00:00:00Z', '2026-06-10T12:00:00.000Z'],
    ['soon', null],
    ['', null],
  ])('reads the date in %j', (text, date) => expect(dateOf(text, NOW)).toBe(date));
  it('turns titles back into words', () => {
    expect(plain('Tips &amp;amp; Tricks &#8217;26 <b>now</b>')).toBe('Tips & Tricks ’26 now');
    expect(plain('Meet the <dialog> element')).toBe('Meet the <dialog> element');
    expect(plain('<p>One</p><p>two</p><script>x()</script>')).toBe('One two');
  });
  it('reads old letters', () =>
    expect(decode(Uint8Array.from([...'<?xml encoding="windows-1252"?>'].map((letter) => letter.charCodeAt(0)).concat(0x92)))).toContain(
      '’',
    ));
});

describe('feeds', () => {
  it('reads RSS, with what is missing left empty', () => {
    const long = `<p>${'word '.repeat(200)}</p><img src="/a.png"><img src="https://x.io/p" width="1" height="1">`;
    const feed = parseFeed(
      rss(
        `<item><title>Full</title><link>https://a.dev/1</link><guid isPermaLink="false">g1</guid><dc:creator>Omar</dc:creator><pubDate>Mon, 01 Jun 2026 10:30:00 GMT</pubDate><content:encoded><![CDATA[${long}]]></content:encoded></item><item><description>Only a line</description></item><item><title>Full again</title><guid>g1</guid></item><item/>`,
      ),
      'https://a.dev/feed',
    );
    expect(feed?.items).toHaveLength(2);
    expect(feed?.items[0]).toMatchObject({
      key: 'g1',
      url: 'https://a.dev/1',
      author: 'Omar',
      date: '2026-06-01T10:30:00.000Z',
      image: 'https://a.dev/a.png',
    });
    expect(feed?.items[0].html).toBe(long);
    expect(feed?.items[0].excerpt.length).toBeLessThan(330);
    expect(feed?.items[1]).toMatchObject({ title: 'Only a line', url: '', date: null, author: '', image: '', html: '' });
  });
  it('reads Atom, and the link that is the page', () => {
    const feed = parseFeed(
      '<feed xmlns="http://www.w3.org/2005/Atom"><title type="html">B &amp;amp; co</title><link rel="self" href="https://b.dev/atom"/><link href="/"/><entry><id>tag:1</id><title>One</title><link rel="edit" href="/e"/><link rel="alternate" href="/one"/><updated>2026-06-01T00:00:00Z</updated><author><name>Ali</name></author><summary type="xhtml"><div>Hi <b>you</b></div></summary></entry></feed>',
      'https://b.dev/atom',
    );
    expect(feed).toMatchObject({
      title: 'B & co',
      site: 'https://b.dev/',
      items: [{ key: 'tag:1', url: 'https://b.dev/one', author: 'Ali', excerpt: 'Hi you' }],
    });
  });
  it('reads RDF, whose items stand beside the channel', () => {
    const feed = parseFeed(
      '<rdf:RDF><channel><title>Old</title><link>https://c.dev</link></channel><item><title>Still here</title><link>https://c.dev/1</link><dc:date>2026-06-01T00:00:00Z</dc:date></item></rdf:RDF>',
      'https://c.dev/rss',
    );
    expect(feed).toMatchObject({ title: 'Old', items: [{ title: 'Still here', url: 'https://c.dev/1' }] });
  });
  it('saves what it can of one that breaks off', () => {
    const feed = parseFeed(
      rss('<item><title>A & B</title><link>https://a.dev/1</link></item><item><title>Cut o').replace('</channel></rss>', ''),
      'https://a.dev/feed',
    );
    expect(feed?.items.map(({ title }) => title)).toEqual(['A & B', 'Cut o']);
  });
  it('knows a page from a feed, and finds the feed in it', () => {
    const page =
      '<html><head><link rel="alternate" type="application/rss+xml" href="/comments/feed"><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head></html>';
    expect(parseFeed(page, 'https://a.dev')).toBeNull();
    expect(feedsIn(page, 'https://a.dev')).toEqual(['https://a.dev/feed.xml']);
  });
});
