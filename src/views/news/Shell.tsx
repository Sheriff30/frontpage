import { type FC, type FormEvent, type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { Sheet, Spinner } from '@components/ui';
import { Conditional } from '@components/utils';

import { KitLink, useKitNavigate } from '@contexts';
import { useAppTranslation, useAuth } from '@hooks/shared';

import { AccountMenu, Brand, MadeBy } from '@views/shell';
import { FULL_ROUTES_PATH } from '@routes';
import { badge, cn } from '@utils';

import { Bookmark, Inbox, Keyboard, Menu, Newspaper, Plus, Rss, Search } from 'lucide-react';

import { KeysDialog } from './KeysDialog';
import { NewsPalette } from './NewsPalette';
import { NewsProvider } from './NewsProvider';
import { Sidebar } from './Sidebar';
import { useNews } from './NewsContext';

const PLACES: Record<string, string> = { t: '/today', h: '/read', s: '/saved', f: '/feeds' };
const SEQUENCE = 1200;
export const isTyping = ({ target }: KeyboardEvent) =>
  target instanceof HTMLElement &&
  !!target.closest('input:not([type=range]), textarea, select, [contenteditable], [role=dialog], [role=menu]');

const TABS = [
  { path: '/today', name: 'today', Icon: Newspaper },
  { path: '/read', name: 'all', Icon: Inbox },
  { path: '/saved', name: 'saved', Icon: Bookmark },
  { path: '/feeds', name: 'manage', Icon: Rss },
] as const;

const Frame: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => {
  const { t } = useAppTranslation('frontpage');
  const { isAuthed } = useAuth();
  const { pathname, search } = useLocation();
  const navigate = useKitNavigate();
  const [params] = useSearchParams();
  const { counts } = useNews();
  const asked = pathname === '/read' ? (params.get('q') ?? '') : '';
  const [text, setText] = useState(asked);
  const [open, setOpen] = useState<'menu' | 'keys' | 'palette' | null>(null);
  const [before, setBefore] = useState({ asked, at: pathname + search, wasG: 0 });
  // The address is the truth: another way there changes the box and shuts the menu.
  if (before.at !== pathname + search) {
    setBefore({ ...before, asked, at: pathname + search });
    if (before.asked !== asked) setText(asked);
    if (open === 'menu') setOpen(null);
  }

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      setOpen('palette');
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event)) return;
    const place = event.timeStamp - before.wasG < SEQUENCE && PLACES[event.key];
    if (place) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setBefore({ ...before, wasG: 0 });
      navigate(place);
    } else if (event.key === 'g') setBefore({ ...before, wasG: event.timeStamp });
    else if (event.key === '?') setOpen('keys');
    else if (event.key === '/') {
      event.preventDefault();
      document.querySelector<HTMLInputElement>('#news-search')?.focus();
    }
  });
  useEffect(() => {
    // First, before the list hears it: "g s" goes to what is saved, and saves nothing.
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, []);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    navigate(text.trim() ? `/read?q=${encodeURIComponent(text.trim())}` : '/read');
  };

  return (
    <div className={cn('app', className)}>
      <header className="top">
        <button type="button" aria-label={t('nav.menu')} onClick={() => setOpen('menu')} className="icon-btn until-lg">
          <Menu aria-hidden className="size-5" />
        </button>
        <KitLink href="/" className="focus-ring">
          <Brand />
        </KitLink>
        <form role="search" onSubmit={handleSearch} className="top-search">
          <Search aria-hidden className="size-4.5" />
          <input
            id="news-search"
            type="search"
            dir="auto"
            value={text}
            aria-label={t('search.label')}
            placeholder={t('search.label')}
            onChange={({ target }) => setText(target.value)}
          />
          <kbd aria-hidden className="from-sm">
            /
          </kbd>
        </form>
        <button
          type="button"
          aria-label={t('keys.title')}
          title={t('keys.title')}
          onClick={() => setOpen('keys')}
          className="icon-btn from-md"
        >
          <Keyboard aria-hidden className="size-5" />
        </button>
        <KitLink href="/feeds" aria-label={t('add.title')} title={t('add.title')} className="icon-btn from-sm">
          <Plus aria-hidden className="size-5" />
        </KitLink>
        <Conditional.If condition={!isAuthed}>
          <KitLink href={FULL_ROUTES_PATH.AUTH.SIGN_UP} title={t('guest')} className="btn from-md">
            {t('join')}
          </KitLink>
        </Conditional.If>
        <AccountMenu isCompact className="icon-btn" />
      </header>
      <aside className="app-side from-lg">
        <Sidebar />
        <MadeBy className="px-5 py-4 text-start" />
      </aside>
      <main id="main" tabIndex={-1} className="app-main">
        {children}
      </main>
      <nav aria-label={t('nav.name')} className="tabs until-lg">
        {TABS.map(({ path, name, Icon }) => (
          <KitLink key={path} href={path} aria-current={pathname === path ? 'page' : undefined}>
            <Icon aria-hidden className="size-5" />
            {t(`nav.${name}`)}
            <Conditional.If condition={name === 'all' && counts.total > 0}>
              <span className="count">{badge(counts.total)}</span>
            </Conditional.If>
          </KitLink>
        ))}
      </nav>
      <Sheet open={open === 'menu'} onOpenChange={(isOpen) => setOpen(isOpen ? 'menu' : null)}>
        <Sheet.Content side="start" title={t('nav.feeds')}>
          <Sidebar />
          <MadeBy className="px-5 py-4 text-start" />
        </Sheet.Content>
      </Sheet>
      <KeysDialog open={open === 'keys'} onOpenChange={(isOpen) => setOpen(isOpen ? 'keys' : null)} />
      <NewsPalette open={open === 'palette'} onOpenChange={(isOpen) => setOpen(isOpen ? 'palette' : null)} onKeys={() => setOpen('keys')} />
    </div>
  );
};

/** The frame every page of the reader stands in. */
export const Shell: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
  <NewsProvider
    waiting={
      <div className="flex h-dvh items-center justify-center">
        <Spinner size="lg" />
      </div>
    }
  >
    <Frame className={className}>{children}</Frame>
  </NewsProvider>
);
