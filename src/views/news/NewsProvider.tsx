import { type FC, type ReactNode, useEffect, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { EmptyState } from '@components/shared';

import type { Desk } from '@app-types';

import { useAppTranslation } from '@hooks/shared';

import { feedKey, useDeskQuery, useFeedQueries } from '@hooks/queries';
import { countsOf, storiesOf } from '@utils';

import { NewsContext } from './NewsContext';

const MINUTE = 60_000;

const Loaded: FC<{ desk: Desk; children: ReactNode }> = ({ desk, children }) => {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const { results } = useFeedQueries(desk.follows, desk.prefs.every);
  const pages = results.map(({ data }) => data);
  const stories = storiesOf(desk, pages);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const refresh = async (follows = desk.follows) => {
    await Promise.all(follows.map(({ url }) => queryClient.refetchQueries({ queryKey: feedKey(url) })));
    setNow(Date.now());
  };

  return (
    <NewsContext
      value={{
        desk,
        pages,
        stories,
        counts: countsOf(stories),
        now,
        isReading: results.some(({ isFetching }) => isFetching),
        waiting: results.filter(({ data }) => !data).length,
        refresh,
      }}
    >
      {children}
    </NewsContext>
  );
};

/** The person's desk and everything their feeds say, for the pages inside. */
export const NewsProvider: FC<{ children: ReactNode; waiting: ReactNode }> = ({ children, waiting }) => {
  const { t } = useAppTranslation('frontpage');
  const { data: desk, isError, refetch } = useDeskQuery();
  if (desk) return <Loaded desk={desk}>{children}</Loaded>;
  if (!isError) return waiting;
  return (
    <EmptyState kind="error" title={t('failed')}>
      <EmptyState.Actions>
        <button type="button" onClick={() => void refetch()} className="btn">
          {t('retry')}
        </button>
      </EmptyState.Actions>
    </EmptyState>
  );
};
