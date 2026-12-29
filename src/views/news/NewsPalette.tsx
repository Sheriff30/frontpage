import type { FC } from 'react';

import { Command } from '@components/ui';

import { useKitNavigate } from '@contexts';
import { useAppTranslation } from '@hooks/shared';

import { LAYOUTS } from '@constants';
import { usePrefs } from '@hooks/mutations';

import { Bookmark, CheckCheck, Inbox, Keyboard, LayoutGrid, Newspaper, Plus, RefreshCw, Rss } from 'lucide-react';

import { SourceMark } from './SourceMark';
import { useNews } from './NewsContext';
import { useReading } from './useReading';

const PLACES = [
  { name: 'today', path: '/today', Icon: Newspaper },
  { name: 'all', path: '/read', Icon: Inbox },
  { name: 'saved', path: '/saved', Icon: Bookmark },
  { name: 'manage', path: '/feeds', Icon: Rss },
] as const;

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onKeys: () => void };

/** Any feed, category, story or action, by typing a few letters of it. */
export const NewsPalette: FC<Props> = ({ open, onOpenChange, onKeys }) => {
  const { t } = useAppTranslation('frontpage');
  const navigate = useKitNavigate();
  const { desk, stories, refresh } = useNews();
  const { readAll } = useReading();
  const { mutate: setPrefs } = usePrefs();
  const run = (work: () => void) => () => {
    onOpenChange(false);
    work();
  };

  return (
    <Command.Dialog title={t('palette.title')} open={open} onOpenChange={onOpenChange}>
      <Command.Input placeholder={t('palette.hint')} />
      <Command.List>
        <Command.Empty>{t('palette.none')}</Command.Empty>
        <Command.Group heading={t('palette.go')}>
          {PLACES.map(({ name, path, Icon }) => (
            <Command.Item key={name} value={t(`nav.${name}`)} onSelect={run(() => navigate(path))}>
              <Icon aria-hidden className="size-4" />
              {t(`nav.${name}`)}
            </Command.Item>
          ))}
          {desk.categories.map(({ id, name }) => (
            <Command.Item key={id} value={`${name} ${id}`} onSelect={run(() => navigate(`/read?category=${id}`))}>
              <span aria-hidden className="dot" />
              <bdi>{name}</bdi>
            </Command.Item>
          ))}
          {desk.follows.map(({ id, title, site }) => (
            <Command.Item key={id} value={`${title} ${id}`} onSelect={run(() => navigate(`/read?feed=${id}`))}>
              <SourceMark title={title} site={site} />
              <bdi>{title}</bdi>
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading={t('palette.do')}>
          <Command.Item value={t('add.title')} onSelect={run(() => navigate('/feeds'))}>
            <Plus aria-hidden className="size-4" />
            {t('add.title')}
          </Command.Item>
          <Command.Item value={t('refresh')} onSelect={run(() => void refresh())}>
            <RefreshCw aria-hidden className="size-4" />
            {t('refresh')}
          </Command.Item>
          <Command.Item value={t('readAll.all')} onSelect={run(() => readAll(desk.follows))}>
            <CheckCheck aria-hidden className="size-4" />
            {t('readAll.all')}
          </Command.Item>
          {LAYOUTS.map((layout) => (
            <Command.Item
              key={layout}
              value={`${t('layouts.name')} ${t(`layouts.${layout}`)}`}
              onSelect={run(() => setPrefs({ ...desk.prefs, layout }))}
            >
              <LayoutGrid aria-hidden className="size-4" />
              {t('layouts.name')}: {t(`layouts.${layout}`)}
            </Command.Item>
          ))}
          <Command.Item value={t('keys.title')} onSelect={run(onKeys)}>
            <Keyboard aria-hidden className="size-4" />
            {t('keys.title')}
          </Command.Item>
        </Command.Group>
        <Command.Group heading={t('palette.stories')}>
          {stories.slice(0, 200).map(({ id, title, source }) => (
            <Command.Item key={id} value={`${title} ${id}`} onSelect={run(() => navigate(`/read?story=${encodeURIComponent(id)}`))}>
              <bdi className="truncate">{title}</bdi>
              <Command.Shortcut>{source}</Command.Shortcut>
            </Command.Item>
          ))}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
};
