'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { Category, Desk, Follow, Mark, NewFollow, Prefs, Story } from '@app-types';

import { useAppTranslation, useToast } from '@hooks/shared';

import { frontApi } from '@api/handlers';
import { storyId } from '@utils';

import { useDeskKey } from '../queries/frontpage';

type Options<T> = {
  change?: (desk: Desk, input: T) => Desk;
  /** What the screen shows is already the whole truth: reading the desk again would only cost. */
  isEnough?: boolean;
};
/** A change that shows at once, and goes back if it is refused. */
const useDeskMutation = <T, R = void>(send: (input: T) => Promise<R>, { change, isEnough }: Options<T> = {}) => {
  const queryClient = useQueryClient();
  const queryKey = useDeskKey();
  const { t } = useAppTranslation('frontpage');
  const { toast } = useToast();
  return useMutation({
    mutationFn: send,
    onMutate: async (input: T) => {
      if (!change) return;
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<Desk>(queryKey);
      queryClient.setQueryData<Desk>(queryKey, (desk) => desk && change(desk, input));
      return before;
    },
    onError: (_error, _input, before) => {
      if (before) queryClient.setQueryData(queryKey, before);
      toast({ title: t('failed'), tone: 'danger' });
    },
    onSettled: (_data, error) => {
      if (error || !isEnough) return queryClient.invalidateQueries({ queryKey });
    },
  });
};

const withMarks = (desk: Desk, marks: Mark[]): Desk => {
  const ids = new Set(marks.map(storyId));
  return { ...desk, marks: [...marks, ...desk.marks.filter((mark) => !ids.has(storyId(mark)))] };
};
export const useMark = () => useDeskMutation((marks: Mark[]) => frontApi.mark(marks), { change: withMarks, isEnough: true });

type Reading = { follows: Pick<Follow, 'id' | 'readUntil'>[]; marks: Mark[] };
export const useSetRead = () =>
  useDeskMutation((reading: Reading) => frontApi.setRead(reading), {
    isEnough: true,
    change: (desk, { follows, marks }) => {
      const until = new Map(follows.map(({ id, readUntil }) => [id, readUntil]));
      return {
        ...desk,
        follows: desk.follows.map((follow) => ({ ...follow, readUntil: until.get(follow.id) ?? follow.readUntil })),
        marks: [...marks, ...desk.marks.filter(({ feed }) => !until.has(feed))],
      };
    },
  });

export const useSave = () =>
  useDeskMutation((story: Story) => frontApi.save(story), {
    change: (desk, { key, url, title, source, excerpt, author, image, at }) => ({
      ...desk,
      saved: [
        { id: '', key, url, title, source, excerpt, author, image, date: new Date(at).toISOString(), savedAt: new Date().toISOString() },
        ...desk.saved,
      ],
    }),
  });
export const useUnsave = () =>
  useDeskMutation((key: string) => frontApi.unsave(key), {
    change: (desk, key) => ({ ...desk, saved: desk.saved.filter((story) => story.key !== key) }),
  });

export const useFollow = () => useDeskMutation((feeds: NewFollow[]) => frontApi.follow(feeds));
export const useChangeFollow = () =>
  useDeskMutation((follow: Pick<Follow, 'id'> & Partial<Pick<Follow, 'title' | 'category' | 'url'>>) => frontApi.changeFollow(follow), {
    change: (desk, { id, ...change }) => ({
      ...desk,
      follows: desk.follows.map((follow) => (follow.id === id ? { ...follow, ...change } : follow)),
    }),
  });
export const useUnfollow = () =>
  useDeskMutation((id: string) => frontApi.unfollow(id), {
    change: (desk, id) => ({ ...desk, follows: desk.follows.filter((follow) => follow.id !== id) }),
  });

export const useAddCategory = () => useDeskMutation((category: Pick<Category, 'name' | 'position'>) => frontApi.addCategory(category));
export const useRenameCategory = () =>
  useDeskMutation((category: Pick<Category, 'id' | 'name'>) => frontApi.renameCategory(category), {
    change: (desk, { id, name }) => ({
      ...desk,
      categories: desk.categories.map((category) => (category.id === id ? { ...category, name } : category)),
    }),
  });
export const useOrderCategories = () =>
  useDeskMutation((ids: string[]) => frontApi.orderCategories(ids), {
    change: (desk, ids) => ({ ...desk, categories: desk.categories.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) }),
  });
export const useRemoveCategory = () =>
  useDeskMutation((id: string) => frontApi.removeCategory(id), {
    change: (desk, id) => ({
      ...desk,
      categories: desk.categories.filter((category) => category.id !== id),
      follows: desk.follows.map((follow) => (follow.category === id ? { ...follow, category: null } : follow)),
    }),
  });
export const usePrefs = () =>
  useDeskMutation((prefs: Prefs) => frontApi.setPrefs(prefs), { change: (desk, prefs) => ({ ...desk, prefs }), isEnough: true });
