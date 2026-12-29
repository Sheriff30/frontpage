import { describe, expect, it } from 'vite-plus/test';

import { readOpml, writeOpml } from './opml';

const follow = (id: string, more = {}) => ({
  title: id,
  url: `https://${id}.dev/rss`,
  site: `https://${id}.dev`,
  category: null as string | null,
  ...more,
});

describe('lists of feeds', () => {
  it('reads what other readers write', () => {
    const file = readOpml(
      '<opml version="2.0"><body><outline text="Web &amp; more"><outline type="rss" text="A" xmlUrl="https://a.dev/rss" htmlUrl="https://a.dev"/><outline text="Deeper"><outline title="B" xmlurl="https://b.dev/rss"/></outline></outline><outline text="A again" xmlUrl="http://a.dev/rss/"/><outline xmlUrl="https://c.dev/rss"/><outline text="Nothing" xmlUrl="ftp://x"/></body></opml>',
    );
    expect(file?.repeats).toBe(1);
    expect(file?.feeds.map(({ title, category }) => [title, category])).toEqual([
      ['A', 'Web & more'],
      ['B', 'Web & more'],
      ['', ''],
    ]);
    expect(readOpml('<rss/>')).toBeNull();
  });
  it('gives out what it can take back', () => {
    const text = writeOpml(
      [follow('a', { title: 'A "b" & <c>', category: '1' }), follow('z')],
      [
        { id: '1', name: 'One & two' },
        { id: '2', name: 'Empty' },
      ],
    );
    expect(text).not.toContain('Empty');
    expect(readOpml(text)?.feeds.map(({ title, category, url }) => [title, category, url])).toEqual([
      ['A "b" & <c>', 'One & two', 'https://a.dev/rss'],
      ['z', '', 'https://z.dev/rss'],
    ]);
  });
});
