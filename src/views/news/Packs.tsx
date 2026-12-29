import type { FC } from 'react';

import { Conditional } from '@components/utils';

import type { NewFollow } from '@app-types';

import { useAppTranslation } from '@hooks/shared';

import { PACKS } from '@constants';
import { useFollow } from '@hooks/mutations';
import { cn } from '@utils';

import { Check, Plus } from 'lucide-react';

import { SourceMark } from './SourceMark';
import { useNews } from './NewsContext';

/** Somewhere to start: a subject at a time, or one feed out of it. */
export const Packs: FC = () => {
  const { t, isRTL } = useAppTranslation('frontpage');
  const { desk } = useNews();
  const { mutate: follow, isPending } = useFollow();
  const known = new Set(desk.follows.map(({ url }) => url));
  return (
    <ul className="packs">
      {PACKS.map(({ name, ar, feeds }, index) => {
        const title = isRTL ? ar : name;
        const fresh = feeds.filter(({ url }) => !known.has(url)).map((feed): NewFollow => ({ ...feed, category: title }));
        return (
          <li key={name} className={`hue-${index % 8}`}>
            <h3>{title}</h3>
            <ul>
              {feeds.map((feed) => (
                <li key={feed.url}>
                  <button
                    type="button"
                    disabled={known.has(feed.url) || isPending}
                    aria-label={t('packs.follow', { title: feed.title })}
                    onClick={() => follow([{ ...feed, category: title }])}
                  >
                    <SourceMark title={feed.title} site={feed.site} />
                    <bdi>{feed.title}</bdi>
                    <Conditional>
                      <Conditional.If condition={known.has(feed.url)}>
                        <Check aria-hidden className="size-4" />
                      </Conditional.If>
                      <Conditional.Else>
                        <Plus aria-hidden className="size-4" />
                      </Conditional.Else>
                    </Conditional>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={!fresh.length || isPending}
              onClick={() => follow(fresh)}
              className={cn('btn w-full', !fresh.length && 'is-quiet')}
            >
              {fresh.length ? t('packs.all', { count: fresh.length }) : t('packs.done')}
            </button>
          </li>
        );
      })}
    </ul>
  );
};
