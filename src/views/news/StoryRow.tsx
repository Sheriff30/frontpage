import type { FC } from 'react';

import { Conditional } from '@components/utils';

import type { Layout, Story } from '@app-types';

import { useAppTranslation } from '@hooks/shared';

import { cn } from '@utils';

import { Bookmark, Circle, CircleCheck } from 'lucide-react';

import { Marked } from './Marked';
import { SourceMark } from './SourceMark';
import { StoryImage } from './StoryImage';
import { useNews } from './NewsContext';
import { useReading } from './useReading';
import { useWhen } from './useWhen';

type Props = {
  story: Story;
  layout: Layout;
  words?: string[];
  isOpen?: boolean;
  isAt?: boolean;
  hasSource?: boolean;
  onOpen: (story: Story) => void;
};

/** One story in a list. How much of it shows, and where, is up to the layout. */
export const StoryRow: FC<Props> = ({ story, layout, words = [], isOpen, isAt, hasSource = true, onOpen }) => {
  const { t } = useAppTranslation('frontpage');
  const when = useWhen();
  const { now, desk } = useNews();
  const { setIsRead, toggleSaved } = useReading();
  const { id, title, excerpt, source, at, image, isRead, isSaved, alsoIn, feed } = story;
  const site = desk.follows.find((follow) => follow.id === feed)?.site ?? story.url;

  return (
    <article id={`story-${id}`} className={cn('story', `is-${layout}`, isRead && 'is-read', isOpen && 'is-open', isAt && 'is-at')}>
      <Conditional.If condition={layout === 'cards' && !!image}>
        <StoryImage key={image} src={image} className="story-image" />
      </Conditional.If>
      <div className="story-words">
        <p className="story-from">
          <Conditional.If condition={hasSource}>
            <SourceMark title={source} site={site} />
            <bdi>{source}</bdi>
          </Conditional.If>
          <time dateTime={new Date(at).toISOString()} title={when.whole(at)}>
            {when.ago(at, now)}
          </time>
          <Conditional.If condition={alsoIn.length > 0}>
            <span className="story-also">{t('alsoIn', { names: alsoIn.join(t('comma')) })}</span>
          </Conditional.If>
        </p>
        <h3 dir="auto">
          <button type="button" onClick={() => onOpen(story)}>
            <Conditional.If condition={!isRead}>
              <span className="sr-only">{t('unread')} </span>
            </Conditional.If>
            <Marked text={title} words={words} />
          </button>
        </h3>
        <Conditional.If condition={!!excerpt && layout !== 'compact'}>
          <p dir="auto" className="story-excerpt">
            <Marked text={excerpt} words={words} />
          </p>
        </Conditional.If>
      </div>
      <div className="story-tools">
        <button
          type="button"
          aria-label={t(isRead ? 'markUnread' : 'markRead')}
          title={t(isRead ? 'markUnread' : 'markRead')}
          onClick={() => setIsRead(story, !isRead)}
          className="icon-btn"
        >
          <Conditional>
            <Conditional.If condition={isRead}>
              <Circle aria-hidden className="size-4.5" />
            </Conditional.If>
            <Conditional.Else>
              <CircleCheck aria-hidden className="size-4.5" />
            </Conditional.Else>
          </Conditional>
        </button>
        <button
          type="button"
          aria-label={t('save')}
          title={t('save')}
          aria-pressed={isSaved}
          onClick={() => toggleSaved(story)}
          className="icon-btn"
        >
          <Bookmark aria-hidden className="size-4.5" />
        </button>
      </div>
    </article>
  );
};
