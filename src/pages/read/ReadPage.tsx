import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { Skeleton } from '@components/ui';
import { EmptyState } from '@components/shared';
import { Conditional } from '@components/utils';

import type { Layout, Story } from '@app-types';

import { KitLink } from '@contexts';
import { useAppTranslation } from '@hooks/shared';

import { isTyping, Packs, Reader, Shell, StoryRow, useNews, useReading, useWhen } from '@views/news';
import { DAY, LAYOUTS, STORIES_STEP } from '@constants';
import { usePrefs } from '@hooks/mutations';
import { cn, followsIn, hasWords, storyId, wordsOf } from '@utils';

import { ArrowUp, CheckCheck, Columns3, LayoutGrid, List, RefreshCw, Rows3 } from 'lucide-react';

const ICONS: Record<Layout, typeof List> = { list: Rows3, compact: List, cards: LayoutGrid, columns: Columns3 };
const PERIODS = { day: DAY, week: 7 * DAY, month: 30 * DAY } as const;
const WAITING = Array.from({ length: 7 }, (_, index) => index);
const NONE = '';

function News() {
  const { t } = useAppTranslation('frontpage');
  const when = useWhen();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const { desk, stories, counts, now, isReading, waiting, refresh } = useNews();
  const { setIsRead, toggleSaved, readAll } = useReading();
  const { mutate: setPrefs } = usePrefs();
  const { categories, follows, saved, prefs } = desk;
  const isSaved = pathname === '/saved';
  const feed = params.get('feed');
  const category = params.get('category');
  const text = params.get('q') ?? '';
  const period = params.get('when') as keyof typeof PERIODS | null;
  const openId = params.get('story');
  const words = wordsOf(text);
  const view = `${pathname}?${feed}&${category}&${text}`;

  const [shown, setShown] = useState(STORIES_STEP);
  const [at, setAt] = useState(NONE);
  /** Stories found later than this wait behind a button: a list must not jump under the eyes. */
  const [since, setSince] = useState(now);
  /** Read here just now: they stay until the view changes, even when only the unread are shown. */
  const [touched, setTouched] = useState<string[]>([]);
  const [before, setBefore] = useState(view);
  const [sort, setSort] = useState<'saved' | 'date'>('saved');
  const sentinel = useRef<HTMLDivElement>(null);
  if (before !== view) {
    setBefore(view);
    setShown(STORIES_STEP);
    setAt(NONE);
    setTouched([]);
    setSince(now);
  }

  const mine = followsIn(follows, { feed, category });
  const ids = new Set(mine.map(({ id }) => id));
  const savedStories = saved.map((story): Story => {
    const live = stories.find(({ key }) => key === story.key);
    const date = story.date ? Date.parse(story.date) : Date.parse(story.savedAt);
    return live
      ? { ...live, isTwin: false }
      : {
          ...story,
          id: storyId({ feed: '', key: story.key }),
          html: '',
          found: 0,
          at: date,
          feed: '',
          category: null,
          isRead: true,
          isSaved: true,
          twins: [],
          alsoIn: [],
          isTwin: false,
        };
  });
  const own = isSaved
    ? sort === 'date'
      ? savedStories.toSorted((a, b) => b.at - a.at)
      : savedStories
    : stories.filter((story) => ids.has(story.feed) && (feed || !story.isTwin));
  const fresh = isSaved ? [] : own.filter(({ found, isRead }) => found > since && !isRead);
  const isLooking = words.length > 0 || !!period;
  const isUnreadOnly = prefs.unreadOnly && !isSaved && !words.length;
  const list = own.filter(
    (story) =>
      (isSaved || story.found <= since || story.isRead) &&
      (!isUnreadOnly || !story.isRead || touched.includes(story.id) || story.id === openId) &&
      (!words.length || hasWords(story, words)) &&
      (!period || now - story.at < PERIODS[period]),
  );
  const layout = prefs.layout === 'columns' && (feed || isSaved || category || isLooking) ? 'list' : prefs.layout;
  const visible = layout === 'columns' ? list : list.slice(0, shown);
  const opened = openId ? (list.find(({ id }) => id === openId) ?? stories.find(({ id }) => id === openId)) : undefined;
  const place = list.findIndex(({ id }) => id === (openId ?? at));
  const title = isSaved
    ? t('nav.saved')
    : feed
      ? mine[0]?.title
      : category === 'none'
        ? t('uncategorized')
        : category
          ? categories.find(({ id }) => id === category)?.name
          : words.length
            ? t('search.title', { text })
            : t('nav.all');
  const unread = isSaved
    ? 0
    : feed
      ? (counts.feeds.get(feed) ?? 0)
      : category
        ? (counts.categories.get(category === 'none' ? null : category) ?? 0)
        : counts.total;

  const setParam = (name: string, value: string | null) =>
    setParams(
      (then) => {
        const next = new URLSearchParams(then);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const reveal = (id: string) =>
    requestAnimationFrame(() => document.querySelector(`#${CSS.escape(`story-${id}`)}`)?.scrollIntoView({ block: 'nearest' }));
  const open = (story: Story) => {
    setAt(story.id);
    setTouched((then) => [...then, story.id]);
    setIsRead(story, true);
    setParam('story', story.id);
  };
  const close = () => {
    const last = openId;
    setParam('story', null);
    if (last)
      requestAnimationFrame(() => {
        reveal(last);
        document.querySelector<HTMLElement>(`#${CSS.escape(`story-${last}`)} h3 button`)?.focus({ preventScroll: true });
      });
  };
  const step = (by: 1 | -1) => {
    const next = list[place < 0 ? 0 : place + by];
    if (!next) return;
    if (place + by >= shown) setShown(shown + STORIES_STEP);
    if (openId) open(next);
    else setAt(next.id);
    reveal(next.id);
  };
  const toggleRead = (story: Story) => {
    setTouched((then) => [...then, story.id]);
    setIsRead(story, !story.isRead);
  };

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event)) return;
    const story = list[place] as Story | undefined;
    const isOnButton = event.target instanceof HTMLElement && !!event.target.closest('button, a');
    const does: Record<string, (() => void) | undefined> = {
      j: () => step(1),
      k: () => step(-1),
      Enter: isOnButton ? undefined : story && (() => open(story)),
      o: story && (() => open(story)),
      v: story?.url ? () => window.open(story.url, '_blank', 'noopener') : undefined,
      m: story && (() => toggleRead(story)),
      s: story && (() => toggleSaved(story)),
      A: isSaved ? undefined : () => readAll(mine),
      r: () => void refresh(mine),
      Escape: openId ? close : undefined,
    };
    const digit = LAYOUTS[Number(event.key) - 1] as Layout | undefined;
    const work = digit ? () => setPrefs({ ...prefs, layout: digit }) : does[event.key];
    if (!work) return;
    event.preventDefault();
    work();
  });
  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const hasMore = visible.length < list.length;
  useEffect(() => {
    const { current } = sentinel;
    if (!current || !hasMore) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setShown((then) => then + STORIES_STEP), {
      root: current.closest('.news-list'),
      rootMargin: '600px',
    });
    watch.observe(current);
    return () => watch.disconnect();
  }, [hasMore, shown]);

  const row = (story: Story) => (
    <StoryRow
      key={story.id}
      story={story}
      layout={layout}
      words={words}
      isOpen={story.id === openId}
      isAt={story.id === at}
      hasSource={!feed}
      onOpen={open}
    />
  );
  const days = Map.groupBy(visible, (story) => (isSaved && sort === 'saved' ? '' : when.day(story.at, now)));

  if (!follows.length && !isSaved)
    return (
      <div className="welcome">
        <h1 className="page-title">{t('welcome.title')}</h1>
        <p>{t('welcome.text')}</p>
        <Packs />
        <p>
          <KitLink href="/feeds" className="link">
            {t('welcome.other')}
          </KitLink>
        </p>
      </div>
    );

  return (
    <div className={cn('news', `is-${layout}`, !!opened && 'has-open')}>
      <div className="news-list">
        <div className="news-head">
          <h1>
            <bdi>{title}</bdi>
            <Conditional.If condition={unread > 0 && !isLooking}>
              <span>{t('unreadCount', { count: unread })}</span>
            </Conditional.If>
          </h1>
          <Conditional>
            <Conditional.If condition={isLooking || !!period}>
              <div className="news-tools">
                <select
                  aria-label={t('search.feed')}
                  value={feed ?? ''}
                  onChange={({ target }) => setParam('feed', target.value)}
                  className="field"
                >
                  <option value="">{t('search.anyFeed')}</option>
                  {follows.map(({ id, title: name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t('search.when')}
                  value={period ?? ''}
                  onChange={({ target }) => setParam('when', target.value)}
                  className="field"
                >
                  <option value="">{t('search.anyTime')}</option>
                  <option value="day">{t('search.day')}</option>
                  <option value="week">{t('search.week')}</option>
                  <option value="month">{t('search.month')}</option>
                </select>
              </div>
            </Conditional.If>
            <Conditional.If condition={isSaved}>
              <div className="news-tools">
                <select
                  aria-label={t('sort.name')}
                  value={sort}
                  onChange={({ target }) => setSort(target.value as typeof sort)}
                  className="field"
                >
                  <option value="saved">{t('sort.saved')}</option>
                  <option value="date">{t('sort.date')}</option>
                </select>
              </div>
            </Conditional.If>
            <Conditional.Else>
              <div className="news-tools">
                <button
                  type="button"
                  aria-pressed={prefs.unreadOnly}
                  onClick={() => setPrefs({ ...prefs, unreadOnly: !prefs.unreadOnly })}
                  className="btn is-quiet"
                >
                  {t('unreadOnly')}
                </button>
                <div role="group" aria-label={t('layouts.name')} className="switch-row">
                  {LAYOUTS.map((each) => {
                    const Icon = ICONS[each];
                    return (
                      <button
                        key={each}
                        type="button"
                        aria-label={t(`layouts.${each}`)}
                        title={t(`layouts.${each}`)}
                        aria-pressed={prefs.layout === each}
                        onClick={() => setPrefs({ ...prefs, layout: each })}
                      >
                        <Icon aria-hidden className="size-4.5" />
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-label={t('refresh')}
                  title={t('refresh')}
                  onClick={() => void refresh(mine)}
                  className="icon-btn"
                >
                  <RefreshCw aria-hidden className={cn('size-4.5', isReading && 'animate-spin')} />
                </button>
                <button
                  type="button"
                  aria-label={t('readAll.here')}
                  title={t('readAll.here')}
                  disabled={!unread}
                  onClick={() => readAll(mine)}
                  className="icon-btn"
                >
                  <CheckCheck aria-hidden className="size-5" />
                </button>
              </div>
            </Conditional.Else>
          </Conditional>
        </div>
        <Conditional.If condition={fresh.length > 0}>
          <button type="button" onClick={() => setSince(now + DAY)} className="fresh">
            <ArrowUp aria-hidden className="size-4" />
            {t('fresh', { count: fresh.length })}
          </button>
        </Conditional.If>
        <Conditional>
          <Conditional.If condition={visible.length === 0 && waiting > 0 && !isSaved}>
            <ul aria-label={t('reading')} className="stories">
              {WAITING.map((each) => (
                <li key={each} className="space-y-2.5 py-5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-6 w-4/5" />
                  <Skeleton className="h-4 w-full" />
                </li>
              ))}
            </ul>
          </Conditional.If>
          <Conditional.If condition={visible.length === 0}>
            <EmptyState
              kind={isLooking ? 'no-results' : 'first-use'}
              titleAs="h2"
              title={t(words.length ? 'empty.search' : isSaved ? 'empty.saved' : 'empty.read')}
              description={t(words.length ? 'empty.searchHint' : isSaved ? 'empty.savedHint' : 'empty.readHint')}
            >
              <EmptyState.Actions>
                <Conditional.If condition={isUnreadOnly}>
                  <button type="button" onClick={() => setPrefs({ ...prefs, unreadOnly: false })} className="btn is-quiet">
                    {t('empty.showRead')}
                  </button>
                </Conditional.If>
              </EmptyState.Actions>
            </EmptyState>
          </Conditional.If>
          <Conditional.If condition={layout === 'columns'}>
            <div className="columns">
              {[...categories.map(({ id, name }) => ({ id: id as string | null, name })), { id: null, name: t('uncategorized') }].map(
                ({ id, name }, index) => {
                  const inside = visible.filter((story) => story.category === id);
                  return (
                    <Conditional.If key={name} condition={inside.length > 0}>
                      <section aria-label={name} className={`hue-${index % 8}`}>
                        <h2>
                          <KitLink href={`/read?category=${id ?? 'none'}`}>
                            <bdi>{name}</bdi>
                          </KitLink>
                        </h2>
                        {inside.slice(0, 12).map(row)}
                      </section>
                    </Conditional.If>
                  );
                },
              )}
            </div>
          </Conditional.If>
          <Conditional.Else>
            {[...days].map(([day, group]) => (
              <section key={day} className="day">
                <h2 className={cn(!day && 'sr-only')}>{day || title}</h2>
                <div className="stories">{group.map(row)}</div>
              </section>
            ))}
          </Conditional.Else>
        </Conditional>
        <div ref={sentinel} />
      </div>
      <Conditional.If condition={!!opened}>
        <Reader
          story={opened ?? stories[0]}
          savedId={saved.find(({ key }) => key === opened?.key)?.id}
          onClose={close}
          onStep={step}
          hasBefore={place > 0}
          hasAfter={place >= 0 && place < list.length - 1}
        />
      </Conditional.If>
    </div>
  );
}

const ReadPage = () => (
  <Shell className="is-reading">
    <News />
  </Shell>
);

export default ReadPage;
