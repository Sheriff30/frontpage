import type { Category, Desk, FeedAnswer, Follow, Mark, NewFollow, Prefs, Saved, Story } from '@app-types';

import { FIRST_PREFS } from '@constants';

import { asSomebody } from './session';

const fail = (error: unknown) => {
  if (error) throw error;
};
const ROWS = 1000;
const MARKS_MAX = 5000;

export const frontApi = {
  async desk(language: string): Promise<Desk> {
    const client = await asSomebody();
    fail((await client.rpc('start', { p_lang: language })).error);
    const [categories, feeds, saved, settings] = await Promise.all([
      client.from('categories').select('id, name, position').order('position').order('created_at'),
      client.from('feeds').select('id, category, url, site, title, read_until').order('created_at').order('title'),
      client
        .from('saved')
        .select('id, key, url, title, source, excerpt, author, image, published_at, saved_at')
        .order('saved_at', { ascending: false })
        .limit(ROWS),
      client.from('settings').select('prefs').maybeSingle(),
    ]);
    for (const { error } of [categories, feeds, saved, settings]) fail(error);
    const marks: Mark[] = [];
    for (let from = 0; from < MARKS_MAX; from += ROWS) {
      const { data, error } = await client
        .from('marks')
        .select('feed, key, is_read')
        .order('marked_at', { ascending: false })
        .order('key')
        .range(from, from + ROWS - 1);
      fail(error);
      for (const { feed, key, is_read } of data ?? []) marks.push({ feed, key, isRead: is_read });
      if ((data?.length ?? 0) < ROWS) break;
    }
    return {
      categories: categories.data ?? [],
      follows: (feeds.data ?? []).map(({ read_until, ...feed }): Follow => ({ ...feed, readUntil: read_until })),
      saved: (saved.data ?? []).map(({ published_at, saved_at, ...story }): Saved => ({ ...story, date: published_at, savedAt: saved_at })),
      marks,
      prefs: { ...FIRST_PREFS, ...(settings.data?.prefs as Partial<Prefs> | undefined) },
    };
  },
  async mark(marks: Mark[]): Promise<void> {
    fail((await (await asSomebody()).from('marks').upsert(marks.map(({ isRead, ...mark }) => ({ ...mark, is_read: isRead })))).error);
  },
  /** Everything in these feeds read up to a moment, with these exceptions and no others. */
  async setRead({ follows, marks }: { follows: Pick<Follow, 'id' | 'readUntil'>[]; marks: Mark[] }): Promise<void> {
    fail((await (await asSomebody()).rpc('set_read', { p_feeds: follows, p_marks: marks })).error);
  },
  async save({ key, url, title, source, excerpt, author, image, html, at }: Story): Promise<void> {
    const row = { key, url, title, source, excerpt, author, image, html, published_at: new Date(at).toISOString() };
    const { error } = await (await asSomebody()).from('saved').insert(row);
    // Saved already, in another tab.
    if (error?.code !== '23505') fail(error);
  },
  async unsave(key: string): Promise<void> {
    fail((await (await asSomebody()).from('saved').delete().eq('key', key)).error);
  },
  async savedHtml(id: string): Promise<string> {
    const { data, error } = await (await asSomebody()).from('saved').select('html').eq('id', id).maybeSingle();
    fail(error);
    return data?.html ?? '';
  },
  /** How many were new. */
  async follow(feeds: NewFollow[]): Promise<number> {
    const { data, error } = await (await asSomebody()).rpc('follow', { p_feeds: feeds });
    fail(error);
    return data ?? 0;
  },
  async changeFollow({
    id,
    title,
    category,
    url,
  }: Pick<Follow, 'id'> & Partial<Pick<Follow, 'title' | 'category' | 'url'>>): Promise<void> {
    fail((await (await asSomebody()).from('feeds').update({ title, category, url }).eq('id', id)).error);
  },
  async unfollow(id: string): Promise<void> {
    fail((await (await asSomebody()).from('feeds').delete().eq('id', id)).error);
  },
  async addCategory({ name, position }: Pick<Category, 'name' | 'position'>): Promise<void> {
    fail((await (await asSomebody()).from('categories').insert({ name, position })).error);
  },
  async renameCategory({ id, name }: Pick<Category, 'id' | 'name'>): Promise<void> {
    fail((await (await asSomebody()).from('categories').update({ name }).eq('id', id)).error);
  },
  async orderCategories(ids: string[]): Promise<void> {
    const client = await asSomebody();
    const results = await Promise.all(ids.map((id, position) => client.from('categories').update({ position }).eq('id', id)));
    for (const { error } of results) fail(error);
  },
  async removeCategory(id: string): Promise<void> {
    fail((await (await asSomebody()).from('categories').delete().eq('id', id)).error);
  },
  async setPrefs(prefs: Prefs): Promise<void> {
    const client = await asSomebody();
    const { data } = await client.auth.getUser();
    fail((await client.from('settings').upsert({ user_id: data.user?.id, prefs })).error);
  },
};

const PATIENCE = 25_000;
/** One feed, read by our own server: a browser isn't let near most of them. */
export const readFeed = async (url: string, signal?: AbortSignal): Promise<FeedAnswer> => {
  const patience = AbortSignal.timeout(PATIENCE);
  try {
    const response = await fetch(`/api/feed?${new URLSearchParams({ url })}`, {
      signal: signal ? AbortSignal.any([signal, patience]) : patience,
    });
    if (!response.ok) return { state: 'error', reason: 'unreachable' };
    return (await response.json()) as FeedAnswer;
  } catch (error) {
    if (signal?.aborted) throw error;
    return { state: 'error', reason: patience.aborted ? 'slow' : 'unreachable' };
  }
};
