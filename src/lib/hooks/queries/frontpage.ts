'use client';

import { useEffect, useState } from 'react';

import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import type { FeedPage, Follow } from '@app-types';

import { useAppTranslation, useAuth } from '@hooks/shared';

import { frontApi, readFeed } from '@api/handlers';
import { LANGUAGES } from '@constants';
import { failPage, feedStore, mergePage, waitOf } from '@utils';

/** Each person's desk under a key of their own, so two never mix. */
export const useDeskKey = () => ['desk', useAuth().currentUser?.userId ?? 'guest'];
export const feedKey = (url: string) => ['feed', url];

export const useDeskQuery = () => {
  const { isRTL } = useAppTranslation('frontpage');
  const queryKey = useDeskKey();
  return useQuery({ queryKey, queryFn: () => frontApi.desk(isRTL ? LANGUAGES.AR : LANGUAGES.EN), staleTime: 5 * 60_000 });
};
export const useSavedHtmlQuery = (id: string | undefined) =>
  useQuery({ queryKey: ['saved', id], queryFn: () => frontApi.savedHtml(id ?? ''), enabled: !!id, staleTime: Infinity });

/**
 * Every feed is a query of its own: a slow one holds nobody up, and a broken one breaks alone. What this browser read last
 * time is put on the page first; then the feeds whose time has come are read again.
 */
export const useFeedQueries = (follows: Follow[], minutes: number) => {
  const queryClient = useQueryClient();
  const urls = follows.map(({ url }) => url);
  const wanted = urls.join('\n');
  const [ready, setReady] = useState<string | null>(null);

  useEffect(() => {
    let isOff = false;
    const lay = async () => {
      const missing = wanted.split('\n').filter((url) => url && !queryClient.getQueryData(feedKey(url)));
      const pages = await Promise.all(missing.map((url) => feedStore.read(url)));
      if (isOff) return;
      for (const [index, page] of pages.entries())
        if (page) queryClient.setQueryData(feedKey(missing[index]), page, { updatedAt: page.triedAt });
      setReady(wanted);
    };
    void lay();
    return () => {
      isOff = true;
    };
  }, [queryClient, wanted]);

  const results = useQueries({
    queries: urls.map((url) => ({
      queryKey: feedKey(url),
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<FeedPage> => {
        const before = queryClient.getQueryData<FeedPage>(feedKey(url));
        const answer = await readFeed(url, signal);
        const now = Date.now();
        const page = answer.state === 'ok' ? mergePage(before, answer.feed, now) : failPage(before, answer.reason, now);
        void feedStore.write(url, page);
        return page;
      },
      enabled: ready === wanted,
      staleTime: ({ state }: { state: { data?: FeedPage } }) => waitOf(state.data, minutes),
      refetchInterval: ({ state }: { state: { data?: FeedPage } }) => {
        const wait = waitOf(state.data, minutes);
        return Number.isFinite(wait) && wait;
      },
      gcTime: Infinity,
      retry: false,
    })),
  });
  return { isLaid: ready !== null, results };
};
