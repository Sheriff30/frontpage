import { createContext, use } from 'react';

import type { Desk, FeedPage, Follow, Story } from '@app-types';

import type { Counts } from '@utils';

export type News = {
  desk: Desk;
  /** One for each feed they follow, in the same order. */
  pages: (FeedPage | undefined)[];
  stories: Story[];
  counts: Counts;
  /** The minute it is, kept up to date. */
  now: number;
  isReading: boolean;
  /** Feeds that haven't said anything yet, on this first look. */
  waiting: number;
  refresh: (follows?: Follow[]) => Promise<void>;
};

export const NewsContext = createContext<News | null>(null);
export const useNews = () => {
  const news = use(NewsContext);
  if (!news) throw new Error('useNews needs a NewsProvider above it');
  return news;
};
