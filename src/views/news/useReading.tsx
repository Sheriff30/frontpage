import { Toast } from '@components/ui';

import type { Follow, Mark, Story } from '@app-types';

import { useAppTranslation, useToast } from '@hooks/shared';

import { useMark, useSave, useSetRead, useUnsave } from '@hooks/mutations';

import { useNews } from './NewsContext';

/** What can be done with a story, or with all of them. */
export const useReading = () => {
  const { t } = useAppTranslation('frontpage');
  const { toast } = useToast();
  const { desk, stories } = useNews();
  const { mutate: mark } = useMark();
  const { mutate: setRead } = useSetRead();
  const { mutate: save } = useSave();
  const { mutate: unsave } = useUnsave();

  const setIsRead = (story: Story, isRead: boolean) => {
    // The same article is read in every feed that has it.
    const marks = [{ feed: story.feed, key: story.key }, ...story.twins].map((ref): Mark => ({ ...ref, isRead }));
    if (story.feed && story.isRead !== isRead) mark(marks);
  };
  const toggleSaved = (story: Story) => (story.isSaved ? unsave(story.key) : save(story));
  const readAll = (follows: Follow[]) => {
    const ids = new Set(follows.map(({ id }) => id));
    const count = stories.filter(({ feed, isRead }) => ids.has(feed) && !isRead).length;
    if (!count) return;
    const before = {
      follows: follows.map(({ id, readUntil }) => ({ id, readUntil })),
      marks: desk.marks.filter(({ feed }) => ids.has(feed)),
    };
    const readUntil = new Date().toISOString();
    setRead({ follows: follows.map(({ id }) => ({ id, readUntil })), marks: [] });
    toast({
      title: t('readAll.done', { count }),
      tone: 'success',
      action: (
        <Toast.Action altText={t('undo')} onClick={() => setRead(before)} className="link">
          {t('undo')}
        </Toast.Action>
      ),
    });
  };
  return { setIsRead, toggleSaved, readAll };
};
