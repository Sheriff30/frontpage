import { type CSSProperties, type FC, useEffect, useRef, useState } from 'react';

import { Popover, Skeleton } from '@components/ui';
import { Conditional } from '@components/utils';

import type { Face, Prefs, Story } from '@app-types';

import { useAppTranslation } from '@hooks/shared';

import { FACES, SIZES_MAX, WIDTHS_MAX } from '@constants';
import { usePrefs } from '@hooks/mutations';
import { useSavedHtmlQuery } from '@hooks/queries';
import { cn, minutesOf } from '@utils';

import { ALargeSmall, ArrowDown, ArrowUp, Bookmark, Circle, ExternalLink, X } from 'lucide-react';

import { cleanArticle } from './articleHtml';
import { StoryImage } from './StoryImage';
import { useNews } from './NewsContext';
import { useReading } from './useReading';
import { useWhen } from './useWhen';

const Look: FC<{ prefs: Prefs }> = ({ prefs }) => {
  const { t } = useAppTranslation('frontpage');
  const { mutate } = usePrefs();
  const set = (change: Partial<Prefs>) => mutate({ ...prefs, ...change });
  const handleFace = (face: Face) => () => set({ face });
  return (
    <Popover>
      <Popover.Trigger aria-label={t('reader.look')} title={t('reader.look')} className="icon-btn">
        <ALargeSmall aria-hidden className="size-5" />
      </Popover.Trigger>
      <Popover.Content align="end" className="w-72 space-y-5 p-4">
        <div role="group" aria-label={t('reader.face')} className="switch-row">
          {FACES.map((face) => (
            <button key={face} type="button" aria-pressed={prefs.face === face} onClick={handleFace(face)} className={`face-${face}`}>
              {t(`faces.${face}`)}
            </button>
          ))}
        </div>
        <label className="slide">
          {t('reader.size')}
          <input type="range" min={0} max={SIZES_MAX} value={prefs.size} onChange={({ target }) => set({ size: Number(target.value) })} />
        </label>
        <label className="slide">
          {t('reader.width')}
          <input
            type="range"
            min={0}
            max={WIDTHS_MAX}
            value={prefs.width}
            onChange={({ target }) => set({ width: Number(target.value) })}
          />
        </label>
      </Popover.Content>
    </Popover>
  );
};

type Props = { story: Story; savedId?: string; onClose: () => void; onStep: (by: 1 | -1) => void; hasBefore: boolean; hasAfter: boolean };

/** One story, to be read. When the feed gives only its first lines, those, and the way to the rest. */
export const Reader: FC<Props> = ({ story, savedId, onClose, onStep, hasBefore, hasAfter }) => {
  const { t } = useAppTranslation('frontpage');
  const when = useWhen();
  const { desk } = useNews();
  const { setIsRead, toggleSaved } = useReading();
  const scroller = useRef<HTMLElement>(null);
  const [done, setDone] = useState(0);
  // A saved story that its feed has dropped is read from the copy.
  const { data: copy, isLoading } = useSavedHtmlQuery(story.html ? undefined : savedId || undefined);
  const html = story.html || copy || '';
  const { prefs } = desk;
  const { id, title, source, author, at, url, excerpt, image, isSaved, isRead, alsoIn } = story;

  useEffect(() => {
    const { current } = scroller;
    current?.scrollTo(0, 0);
    current?.focus({ preventScroll: true });
  }, [id]);

  const handleScroll = () => {
    const { current } = scroller;
    if (current) setDone(Math.min(1, current.scrollTop / Math.max(1, current.scrollHeight - current.clientHeight)));
  };

  return (
    <section
      ref={scroller}
      tabIndex={-1}
      aria-label={title}
      onScroll={handleScroll}
      style={{ '--done': done } as CSSProperties}
      className="reader"
    >
      <div className="reader-bar">
        <button type="button" aria-label={t('reader.close')} title={t('reader.close')} onClick={onClose} className="icon-btn">
          <X aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          aria-label={t('reader.before')}
          title={t('reader.before')}
          disabled={!hasBefore}
          onClick={() => onStep(-1)}
          className="icon-btn"
        >
          <ArrowUp aria-hidden className="size-5" />
        </button>
        <button
          type="button"
          aria-label={t('reader.after')}
          title={t('reader.after')}
          disabled={!hasAfter}
          onClick={() => onStep(1)}
          className="icon-btn"
        >
          <ArrowDown aria-hidden className="size-5" />
        </button>
        <span className="grow" />
        <Look prefs={prefs} />
        <Conditional.If condition={!!story.feed}>
          <button
            type="button"
            aria-label={t(isRead ? 'markUnread' : 'markRead')}
            title={t(isRead ? 'markUnread' : 'markRead')}
            onClick={() => setIsRead(story, !isRead)}
            className="icon-btn"
          >
            <Circle aria-hidden className={cn('size-4.5', !isRead && 'fill-accent text-accent')} />
          </button>
        </Conditional.If>
        <button
          type="button"
          aria-label={t('save')}
          title={t('save')}
          aria-pressed={isSaved}
          onClick={() => toggleSaved(story)}
          className="icon-btn"
        >
          <Bookmark aria-hidden className="size-5" />
        </button>
        <Conditional.If condition={!!url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn is-quiet">
            <ExternalLink aria-hidden className="size-4" />
            <span className="max-sm:sr-only">{t('reader.original')}</span>
          </a>
        </Conditional.If>
      </div>
      <article dir="auto" className={cn('paper', `face-${prefs.face}`, `text-step-${prefs.size}`, `measure-${prefs.width}`)}>
        <header>
          <p className="paper-from">
            <bdi>{source}</bdi>
          </p>
          <h1>{title}</h1>
          <p className="paper-by">
            <Conditional.If condition={!!author}>
              <bdi>{t('reader.by', { author })}</bdi>
            </Conditional.If>
            <time dateTime={new Date(at).toISOString()}>{when.whole(at)}</time>
            <Conditional.If condition={!!html}>
              <span>{t('reader.minutes', { count: minutesOf(html) })}</span>
            </Conditional.If>
          </p>
          <Conditional.If condition={alsoIn.length > 0}>
            <p className="paper-by">{t('alsoIn', { names: alsoIn.join(t('comma')) })}</p>
          </Conditional.If>
        </header>
        <Conditional>
          <Conditional.If condition={!!html}>
            <div className="prose" dangerouslySetInnerHTML={{ __html: cleanArticle(html, url) }} />
          </Conditional.If>
          <Conditional.If condition={isLoading}>
            <Skeleton className="h-40 w-full" />
          </Conditional.If>
          <Conditional.Else>
            <Conditional.If condition={!!image}>
              <StoryImage key={image} src={image} className="paper-image" />
            </Conditional.If>
            <div className="prose">
              <p>{excerpt || t('reader.nothing')}</p>
            </div>
          </Conditional.Else>
        </Conditional>
        <Conditional.If condition={!!url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn mt-10">
            <ExternalLink aria-hidden className="size-4" />
            {t(html ? 'reader.open' : 'reader.rest', { source })}
          </a>
        </Conditional.If>
      </article>
    </section>
  );
};
