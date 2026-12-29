import type { Category, Desk, FeedPage, Follow, FrontPage, Health, KeptItem, ParsedFeed, Reason, Story, StoryRef } from '@app-types';

import { DAY, KEPT_MAX, QUIET_DAYS } from '@constants';

// ---------------------------------------------------------------- what is kept of a feed

/** A new reading of a feed, laid over the last one: what the feed has dropped since stays, what it has changed changes. */
export const mergePage = (before: FeedPage | undefined, feed: ParsedFeed, now: number): FeedPage => {
  const known = new Map(before?.items.map((item) => [item.key, item]));
  const fresh = feed.items.map((item): KeptItem => {
    const old = known.get(item.key);
    known.delete(item.key);
    return { ...item, found: old ? old.found : before?.readAt ? now : 0, at: item.date ? Date.parse(item.date) : (old?.at ?? now) };
  });
  const items = [...fresh, ...known.values()].toSorted((a, b) => b.at - a.at).slice(0, KEPT_MAX);
  return { items, description: feed.description, readAt: now, triedAt: now, failures: 0, reason: null };
};
/** A try that failed takes nothing away. */
export const failPage = (before: FeedPage | undefined, reason: Reason, now: number): FeedPage => ({
  items: before?.items ?? [],
  description: before?.description ?? '',
  readAt: before?.readAt ?? 0,
  triedAt: now,
  failures: (before?.failures ?? 0) + 1,
  reason,
});
/** How long to leave a feed alone: as often as asked, then twice as long after every failure, up to a day. */
export const waitOf = (page: Pick<FeedPage, 'failures'> | undefined, minutes: number) => {
  const usual = minutes * 60_000;
  if (!page?.failures) return usual || Infinity;
  return usual ? Math.min(usual * 2 ** Math.min(page.failures, 10), DAY) : Infinity;
};
export const healthOf = (page: FeedPage | undefined, now: number): Health => {
  if (!page) return 'waiting';
  if (page.reason) return page.reason === 'missing' && page.failures > 2 ? 'gone' : 'failing';
  return page.items.length && now - page.items[0].at > QUIET_DAYS * DAY ? 'quiet' : 'fine';
};

// ---------------------------------------------------------------- stories

const TRACKING = /^(?:utm_\w+|ref|source|fbclid|gclid|mc_[ce]id|rss)$/i;
/** One article has many addresses. This is the one they have in common. */
export const canonical = (href: string) => {
  const url = URL.parse(href);
  if (!url) return '';
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  url.searchParams.sort();
  return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/$/, '')}${url.search}`.toLowerCase();
};
export const hostOf = (href: string) => URL.parse(href)?.hostname.replace(/^www\./, '') ?? '';
export const storyId = ({ feed, key }: StoryRef) => `${feed}/${key}`;

/** Every story of every feed, newest first. One that several feeds have is told once, by the one that wrote it. */
export const storiesOf = (
  { follows, marks, saved }: Pick<Desk, 'follows' | 'marks' | 'saved'>,
  pages: (FeedPage | undefined)[],
): Story[] => {
  const marked = new Map(marks.map((mark) => [storyId(mark), mark.isRead]));
  const kept = new Set(saved.map(({ key }) => key));
  const byAddress = new Map<string, Story[]>();
  const all = follows.flatMap(({ id: feed, title, site, category, readUntil }, index) => {
    const until = Date.parse(readUntil);
    return (pages[index]?.items ?? []).map((item): Story => {
      const id = storyId({ feed, key: item.key });
      const story: Story = {
        ...item,
        id,
        feed,
        source: title,
        category,
        isRead: marked.get(id) ?? item.at <= until,
        isSaved: kept.has(item.key),
        twins: [],
        alsoIn: [],
        isTwin: false,
      };
      const address = canonical(item.url);
      if (address && address.includes('/')) {
        const others = byAddress.get(address) ?? [];
        // The writer's own feed goes first.
        if (hostOf(site) === hostOf(item.url)) others.unshift(story);
        else others.push(story);
        byAddress.set(address, others);
      }
      return story;
    });
  });
  for (const group of byAddress.values()) {
    if (group.length < 2) continue;
    for (const story of group) {
      const others = group.filter((other) => other !== story);
      story.twins = others.map(({ feed, key }) => ({ feed, key }));
      story.alsoIn = [...new Set(others.map(({ source }) => source))].filter((source) => source !== story.source);
      story.isTwin = story !== group[0];
    }
  }
  return all.toSorted((a, b) => b.at - a.at);
};

export type Counts = { total: number; categories: Map<string | null, number>; feeds: Map<string, number> };
/** What is left to read. A story in two feeds counts in both, and once in the whole. */
export const countsOf = (stories: Story[]): Counts => {
  const counts: Counts = { total: 0, categories: new Map(), feeds: new Map() };
  for (const { isRead, isTwin, feed, category } of stories) {
    if (isRead) continue;
    counts.feeds.set(feed, (counts.feeds.get(feed) ?? 0) + 1);
    if (isTwin) continue;
    counts.total++;
    counts.categories.set(category, (counts.categories.get(category) ?? 0) + 1);
  }
  return counts;
};

const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replaceAll(/[\u0300-\u036f\u064b-\u0655]/g, '')
    .replaceAll(/[أإآ]/g, 'ا')
    .replaceAll('ة', 'ه')
    .replaceAll('ى', 'ي');
export const wordsOf = (text: string) => fold(text).split(/\s+/).filter(Boolean);
/** Every word has to be somewhere in it. */
export const hasWords = (story: { title: string; excerpt: string; source: string; author: string }, words: string[]) => {
  const text = fold(`${story.title} ${story.excerpt} ${story.source} ${story.author}`);
  return words.every((word) => text.includes(word));
};
/** A text cut where the words were found, to mark them. */
export const piecesOf = (text: string, words: string[]): { text: string; isFound: boolean }[] => {
  const long = words.filter((word) => word.length > 1).map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!long.length) return [{ text, isFound: false }];
  return text
    .split(new RegExp(`(${long.join('|')})`, 'giu'))
    .map((piece, index) => ({ text: piece, isFound: index % 2 === 1 }))
    .filter((piece) => piece.text);
};

export const minutesOf = (html: string) => Math.max(1, Math.round(html.replaceAll(/<[^>]*>/g, ' ').split(/\s+/).length / 230));

// ---------------------------------------------------------------- the front page

const PER_FEED = 2;
const PER_SECTION = 3;
const BRIEFS = 10;
/**
 * What somebody who looks once a day should see first. A story that more than one of their feeds has is news. A feed that
 * writes twice a year has something to say when it does. One that writes forty a day gets no more room than the others.
 */
export const frontPageOf = (stories: Story[], categories: Category[], since: number, now: number): FrontPage => {
  const pool = stories.filter(({ at, isTwin }) => at >= since && !isTwin);
  const perFeed = new Map<string, number>();
  for (const { feed } of pool) perFeed.set(feed, (perFeed.get(feed) ?? 0) + 1);
  const span = Math.max(1, now - since);
  const score = ({ twins, feed, at, html, image }: Story) =>
    Math.min(twins.length, 3) * 3 + 3 / (perFeed.get(feed) ?? 1) + 2 * ((at - since) / span) + (html ? 0.6 : 0) + (image ? 0.4 : 0);
  const ranked = pool.map((story) => ({ story, score: score(story) })).toSorted((a, b) => b.score - a.score);
  const used = new Map<string, number>();
  const picked = ranked.flatMap(({ story }) => {
    const count = used.get(story.feed) ?? 0;
    if (count >= PER_FEED) return [];
    used.set(story.feed, count + 1);
    return [story];
  });
  const lead = picked.find(({ excerpt }) => excerpt.length > 60) ?? picked[0] ?? null;
  const rest = picked.filter((story) => story !== lead);
  const sections = [...categories.map(({ id }) => id), null].flatMap((category) => {
    const own = rest.filter((story) => story.category === category).slice(0, PER_SECTION);
    return own.length ? [{ category, stories: own }] : [];
  });
  const shown = new Set([lead, ...sections.flatMap((section) => section.stories)]);
  return {
    lead,
    sections,
    briefs: ranked.flatMap(({ story }) => (shown.has(story) ? [] : [story])).slice(0, BRIEFS),
    total: pool.length,
    sources: perFeed.size,
  };
};

/** The feeds a view is about. */
export const followsIn = (follows: Follow[], { feed, category }: { feed?: string | null; category?: string | null }) =>
  follows.filter((follow) =>
    feed ? follow.id === feed : category ? follow.category === category || (category === 'none' && !follow.category) : true,
  );
export const badge = (count: number) => (count > 99 ? '99+' : String(count));
/** A colour of its own for every name, always the same one. */
export const hueOf = (name: string) => [...name].reduce((sum, letter) => (sum * 33 + (letter.codePointAt(0) ?? 0)) >>> 0, 5) % 8;
