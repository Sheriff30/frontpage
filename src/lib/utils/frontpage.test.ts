import { describe, expect, it } from 'vite-plus/test';

import type { Desk, FeedItem, FeedPage, ParsedFeed } from '@app-types';

import { DAY } from '@constants';

import {
  canonical,
  countsOf,
  failPage,
  frontPageOf,
  hasWords,
  healthOf,
  mergePage,
  piecesOf,
  storiesOf,
  waitOf,
  wordsOf,
} from './frontpage';

const NOW = Date.parse('2026-06-10T12:00:00Z');
const item = (key: string, more: Partial<FeedItem> = {}): FeedItem => ({
  key,
  url: `https://a.dev/${key}`,
  title: key,
  excerpt: '',
  html: '',
  author: '',
  date: null,
  image: '',
  ...more,
});
const feed = (...items: FeedItem[]): ParsedFeed => ({ title: 'A', description: '', site: 'https://a.dev', items });
const page = (...items: FeedItem[]): FeedPage => mergePage(undefined, feed(...items), NOW);
const follow = (id: string, more = {}) => ({
  id,
  title: id,
  url: `https://${id}.dev/rss`,
  site: `https://${id}.dev`,
  category: null,
  readUntil: '2026-06-01T00:00:00Z',
  ...more,
});
const desk = (more: Partial<Desk>): Pick<Desk, 'follows' | 'marks' | 'saved'> => ({ follows: [], marks: [], saved: [], ...more });

describe('what is kept of a feed', () => {
  it('knows what turned up since, and keeps what the feed has dropped', () => {
    const first = page(item('a'), item('b', { date: '2026-06-01T00:00:00Z' }));
    const then = mergePage(first, feed(item('c'), item('a', { title: 'a, corrected' })), NOW + 1000);
    expect(then.items.map(({ key, found }) => [key, found])).toEqual([
      ['c', NOW + 1000],
      ['a', 0],
      ['b', 0],
    ]);
    // Without a date of its own it is from the day it was found, and stays from then.
    expect(then.items[1]).toMatchObject({ title: 'a, corrected', at: NOW });
  });
  it('loses nothing to a failure, and waits longer after each', () => {
    const failed = failPage(failPage(page(item('a')), 'slow', NOW), 'missing', NOW);
    expect(failed.items).toHaveLength(1);
    expect([waitOf(page(), 30), waitOf(failed, 30), waitOf({ failures: 99 }, 30), waitOf(failed, 0)]).toEqual([
      1_800_000,
      7_200_000,
      DAY,
      Infinity,
    ]);
  });
  it('tells a quiet feed from a dead one', () => {
    const missing = { ...page(), reason: 'missing' as const };
    expect(healthOf(undefined, NOW)).toBe('waiting');
    expect(healthOf(page(item('a', { date: '2026-06-09T00:00:00Z' })), NOW)).toBe('fine');
    expect(healthOf(page(item('a', { date: '2026-01-09T00:00:00Z' })), NOW)).toBe('quiet');
    expect([healthOf({ ...missing, failures: 1 }, NOW), healthOf({ ...missing, failures: 3 }, NOW)]).toEqual(['failing', 'gone']);
  });
});

describe('stories', () => {
  it('sees through tracking, slashes and www', () => {
    expect(canonical('https://www.a.dev/One/?utm_source=rss&b=2&a=1#top')).toBe(canonical('http://a.dev/one?a=1&b=2'));
    expect(canonical('nonsense')).toBe('');
  });
  it('is read by date, unless somebody said otherwise', () => {
    const marks = [
      { feed: 'a', key: 'old', isRead: false },
      { feed: 'a', key: 'new', isRead: true },
    ];
    const stories = storiesOf(desk({ follows: [follow('a')], marks }), [
      page(
        item('old', { date: '2026-05-01T00:00:00Z' }),
        item('new', { date: '2026-06-09T00:00:00Z' }),
        item('newer', { date: '2026-06-10T00:00:00Z' }),
      ),
    ]);
    expect(stories.map(({ key, isRead }) => [key, isRead])).toEqual([
      ['newer', false],
      ['new', true],
      ['old', false],
    ]);
  });
  it('tells a story once, from the one who wrote it', () => {
    const shared = 'https://b.dev/story';
    const stories = storiesOf(desk({ follows: [follow('a', { category: 'x' }), follow('b', { category: 'y' })] }), [
      page(item('1', { url: `${shared}?utm_medium=feed` })),
      page(item('2', { url: shared })),
    ]);
    expect(stories.find(({ feed: id }) => id === 'b')).toMatchObject({ isTwin: false, alsoIn: ['a'], twins: [{ feed: 'a', key: '1' }] });
    const counts = countsOf(stories);
    expect([counts.total, counts.feeds.get('a'), counts.categories.get('x'), counts.categories.get('y')]).toEqual([1, 1, undefined, 1]);
  });
  it('finds words without minding accents or alefs, and shows where', () => {
    expect(hasWords({ title: 'Café', excerpt: 'أخبار', source: '', author: '' }, wordsOf('cafe اخبار'))).toBe(true);
    expect(piecesOf('A CSS (grid) guide', ['css', '(grid'])).toEqual([
      { text: 'A ', isFound: false },
      { text: 'CSS', isFound: true },
      { text: ' ', isFound: false },
      { text: '(grid', isFound: true },
      { text: ') guide', isFound: false },
    ]);
  });
});

describe('the front page', () => {
  it('leads with what several feeds have, and lets nobody shout', () => {
    const at = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
    const loud = Array.from({ length: 30 }, (_, index) => item(`loud${index}`, { url: `https://a.dev/${index}`, date: at(1) }));
    const shared = item('big', { url: 'https://b.dev/big', date: at(20), excerpt: 'x'.repeat(80) });
    const stories = storiesOf(desk({ follows: [follow('a', { category: 'x' }), follow('b', { category: 'y' }), follow('c')] }), [
      page(...loud, { ...shared, key: 'link' }),
      page(shared),
      page(item('rare', { url: 'https://c.dev/r', date: at(23) }), item('ancient', { url: 'https://c.dev/a', date: at(90) })),
    ]);
    const front = frontPageOf(
      stories,
      [
        { id: 'x', name: '', position: 0 },
        { id: 'y', name: '', position: 1 },
      ],
      NOW - DAY,
      NOW,
    );
    expect(front.lead?.key).toBe('big');
    expect(front.sections.map(({ category, stories: own }) => [category, own.length])).toEqual([
      ['x', 2],
      [null, 1],
    ]);
    expect([front.total, front.sources, front.briefs.length]).toEqual([32, 3, 10]);
  });
});
