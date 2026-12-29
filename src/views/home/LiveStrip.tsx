import type { FC } from 'react';

import { useQueries } from '@tanstack/react-query';
import { Conditional } from '@components/utils';

import type { FeedItem } from '@app-types';

import { useAppTranslation } from '@hooks/shared';

import { readFeed } from '@api/handlers';
import { PACKS } from '@constants';

const SHOWN = PACKS.flatMap(({ feeds }) => feeds.slice(0, 1)).slice(0, 4);

/** What four of the feeds say at this very moment. When they don't answer, the page simply goes on without them. */
export const LiveStrip: FC = () => {
  const { t } = useAppTranslation('frontpage');
  const results = useQueries({
    queries: SHOWN.map(({ url }) => ({
      queryKey: ['strip', url],
      queryFn: ({ signal }: { signal: AbortSignal }) => readFeed(url, signal),
      staleTime: Infinity,
      retry: false,
    })),
  });
  const latest = results.flatMap(({ data }, index): (FeedItem & { source: string })[] =>
    data?.state === 'ok' ? data.feed.items.slice(0, 1).map((item) => ({ ...item, source: SHOWN[index].title })) : [],
  );
  return (
    <Conditional.If condition={latest.length > 1}>
      <section className="strip">
        <h2>{t('home.live')}</h2>
        <ul>
          {latest.map(({ key, url, title, source }) => (
            <li key={key}>
              <p>{source}</p>
              <h3 dir="auto">
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {title}
                </a>
              </h3>
            </li>
          ))}
        </ul>
      </section>
    </Conditional.If>
  );
};
