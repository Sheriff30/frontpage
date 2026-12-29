import type { FC } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { Conditional } from '@components/utils';

import { KitLink } from '@contexts';
import { useAppTranslation } from '@hooks/shared';

import { badge, cn, healthOf } from '@utils';

import { Bookmark, CircleCheck, Inbox, Newspaper, TriangleAlert } from 'lucide-react';

import { SourceMark } from './SourceMark';
import { useNews } from './NewsContext';

const Count: FC<{ count: number }> = ({ count }) => (
  <Conditional.If condition={count > 0}>
    <span className="count">{badge(count)}</span>
  </Conditional.If>
);

/** Everything they follow, and how much of it is waiting. */
export const Sidebar: FC = () => {
  const { t } = useAppTranslation('frontpage');
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const { desk, counts, pages, now } = useNews();
  const { categories, follows, saved } = desk;
  const feed = params.get('feed');
  const category = params.get('category');
  const isAll = pathname === '/read' && !feed && !category;
  const failing = pages.filter((page) => ['failing', 'gone'].includes(healthOf(page, now))).length;
  const groups = [...categories.map(({ id, name }) => ({ id, name })), { id: 'none', name: t('uncategorized') }].map((group) => ({
    ...group,
    follows: follows.filter((follow) => (follow.category ?? 'none') === group.id),
  }));

  return (
    <nav aria-label={t('nav.feeds')} className="side">
      <ul>
        <li>
          <KitLink href="/today" aria-current={pathname === '/today' ? 'page' : undefined}>
            <Newspaper aria-hidden />
            {t('nav.today')}
          </KitLink>
        </li>
        <li>
          <KitLink href="/read" aria-current={isAll ? 'page' : undefined}>
            <Inbox aria-hidden />
            {t('nav.all')}
            <Count count={counts.total} />
          </KitLink>
        </li>
        <li>
          <KitLink href="/saved" aria-current={pathname === '/saved' ? 'page' : undefined}>
            <Bookmark aria-hidden />
            {t('nav.saved')}
            <Count count={saved.length} />
          </KitLink>
        </li>
      </ul>
      {groups.map((group, index) => (
        <Conditional.If key={group.id} condition={group.id !== 'none' || group.follows.length > 0}>
          <section>
            <h2>
              <KitLink href={`/read?category=${group.id}`} aria-current={category === group.id ? 'page' : undefined}>
                <span aria-hidden className={cn('dot', `hue-${index % 8}`)} />
                <bdi>{group.name}</bdi>
                <Count count={counts.categories.get(group.id === 'none' ? null : group.id) ?? 0} />
              </KitLink>
            </h2>
            <ul>
              {group.follows.map(({ id, title, site }) => (
                <li key={id}>
                  <KitLink href={`/read?feed=${id}`} aria-current={feed === id ? 'page' : undefined}>
                    <SourceMark title={title} site={site} />
                    <bdi>{title}</bdi>
                    <Count count={counts.feeds.get(id) ?? 0} />
                  </KitLink>
                </li>
              ))}
            </ul>
          </section>
        </Conditional.If>
      ))}
      <KitLink
        href="/feeds"
        aria-current={pathname === '/feeds' ? 'page' : undefined}
        className={cn('side-health', failing > 0 && 'is-failing')}
      >
        <Conditional>
          <Conditional.If condition={failing > 0}>
            <TriangleAlert aria-hidden />
            {t('health.failingCount', { count: failing })}
          </Conditional.If>
          <Conditional.Else>
            <CircleCheck aria-hidden />
            {t('health.allFine')}
          </Conditional.Else>
        </Conditional>
      </KitLink>
    </nav>
  );
};
