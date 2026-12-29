import { type FC, type FormEvent, useState } from 'react';

import { ConfirmDialog } from '@components/shared';
import { Conditional } from '@components/utils';

import type { Category, Follow, Health } from '@app-types';

import { useAppTranslation, useToast } from '@hooks/shared';

import { AddFeed, loadWriter, OpmlDialog, Packs, Shell, SourceMark, useNews, useWhen } from '@views/news';
import { INTERVALS } from '@constants';
import {
  useAddCategory,
  useChangeFollow,
  useOrderCategories,
  usePrefs,
  useRemoveCategory,
  useRenameCategory,
  useUnfollow,
} from '@hooks/mutations';
import { feedStore, healthOf } from '@utils';

import { ArrowDown, ArrowUp, Check, FileDown, FileUp, PencilLine, RefreshCw, Trash2 } from 'lucide-react';

const HEALTHS: Health[] = ['fine', 'quiet', 'failing', 'gone', 'waiting'];

const FeedRow: FC<{ follow: Follow }> = ({ follow }) => {
  const { t } = useAppTranslation('frontpage');
  const when = useWhen();
  const { desk, pages, now, refresh } = useNews();
  const { mutate: change } = useChangeFollow();
  const { mutate: unfollow } = useUnfollow();
  const [isEditing, setIsEditing] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const { id, title, url, site, category } = follow;
  const page = pages[desk.follows.findIndex((each) => each.id === id)];
  const health = healthOf(page, now);

  const handleTitle = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('title') ?? '').trim();
    if (name) change({ id, title: name });
    setIsEditing(false);
  };
  const handleRemove = () => {
    void feedStore.forget(url);
    unfollow(id);
  };

  return (
    <li className="feed">
      <SourceMark title={title} site={site} />
      <div className="feed-name">
        <Conditional>
          <Conditional.If condition={isEditing}>
            <form onSubmit={handleTitle} className="flex gap-2">
              <input
                name="title"
                autoFocus
                dir="auto"
                defaultValue={title}
                maxLength={120}
                aria-label={t('add.name')}
                className="field w-full"
              />
              <button type="submit" aria-label={t('saveName')} className="icon-btn">
                <Check aria-hidden className="size-5" />
              </button>
            </form>
          </Conditional.If>
          <Conditional.Else>
            <h3>
              <bdi>{title}</bdi>
            </h3>
            <p dir="ltr">{url}</p>
          </Conditional.Else>
        </Conditional>
      </div>
      <div className={`feed-health is-${health}`}>
        <p>{page?.reason ? t(`problems.${page.reason}`) : t(`health.${health}`)}</p>
        <Conditional.If condition={!!page?.readAt}>
          <p className="text-fg-muted">{t('health.readAt', { when: when.ago(page?.readAt ?? 0, now) })}</p>
        </Conditional.If>
      </div>
      <select
        aria-label={t('categoryOf', { title })}
        value={category ?? ''}
        onChange={({ target }) => change({ id, category: target.value || null })}
        className="field"
      >
        <option value="">{t('uncategorized')}</option>
        {desk.categories.map((each) => (
          <option key={each.id} value={each.id}>
            {each.name}
          </option>
        ))}
      </select>
      <div className="flex">
        <button
          type="button"
          aria-label={t('refreshOne', { title })}
          title={t('refresh')}
          onClick={() => void refresh([follow])}
          className="icon-btn"
        >
          <RefreshCw aria-hidden className="size-4.5" />
        </button>
        <button
          type="button"
          aria-label={t('renameOne', { title })}
          title={t('rename')}
          onClick={() => setIsEditing(!isEditing)}
          className="icon-btn"
        >
          <PencilLine aria-hidden className="size-4.5" />
        </button>
        <button
          type="button"
          aria-label={t('unfollowOne', { title })}
          title={t('unfollow')}
          onClick={() => setIsRemoving(true)}
          className="icon-btn"
        >
          <Trash2 aria-hidden className="size-4.5" />
        </button>
      </div>
      <ConfirmDialog
        open={isRemoving}
        onOpenChange={setIsRemoving}
        title={t('unfollowing', { title })}
        description={t('unfollowingText')}
        confirmLabel={t('unfollow')}
        cancelLabel={t('cancel')}
        tone="danger"
        onConfirm={handleRemove}
      />
    </li>
  );
};

const CategoryHead: FC<{ category: Category; index: number }> = ({ category: { id, name }, index }) => {
  const { t } = useAppTranslation('frontpage');
  const { desk } = useNews();
  const { mutate: rename } = useRenameCategory();
  const { mutate: order } = useOrderCategories();
  const { mutate: remove } = useRemoveCategory();
  const [isRemoving, setIsRemoving] = useState(false);
  const ids = desk.categories.map((each) => each.id);
  const move = (by: 1 | -1) => {
    const next = ids.filter((each) => each !== id);
    next.splice(index + by, 0, id);
    order(next);
  };
  const handleName = (value: string) => {
    if (value.trim() && value.trim() !== name) rename({ id, name: value.trim() });
  };
  return (
    <div className="category-head">
      <input
        key={name}
        dir="auto"
        defaultValue={name}
        maxLength={40}
        aria-label={t('categoryName')}
        onBlur={({ target }) => handleName(target.value)}
      />
      <button type="button" aria-label={t('moveUp', { name })} disabled={index === 0} onClick={() => move(-1)} className="icon-btn">
        <ArrowUp aria-hidden className="size-4.5" />
      </button>
      <button
        type="button"
        aria-label={t('moveDown', { name })}
        disabled={index === ids.length - 1}
        onClick={() => move(1)}
        className="icon-btn"
      >
        <ArrowDown aria-hidden className="size-4.5" />
      </button>
      <button type="button" aria-label={t('removeCategory', { name })} onClick={() => setIsRemoving(true)} className="icon-btn">
        <Trash2 aria-hidden className="size-4.5" />
      </button>
      <ConfirmDialog
        open={isRemoving}
        onOpenChange={setIsRemoving}
        title={t('removeCategory', { name })}
        description={t('removeCategoryText')}
        confirmLabel={t('remove')}
        cancelLabel={t('cancel')}
        tone="danger"
        onConfirm={() => remove(id)}
      />
    </div>
  );
};

function Feeds() {
  const { t } = useAppTranslation('frontpage');
  const { toast } = useToast();
  const { desk, pages, now } = useNews();
  const { mutate: setPrefs } = usePrefs();
  const { mutate: addCategory } = useAddCategory();
  const [isImporting, setIsImporting] = useState(false);
  const { categories, follows, prefs } = desk;
  const healths = pages.map((page) => healthOf(page, now));
  const loose = follows.filter(({ category }) => !category);

  const handleExport = async () => {
    const writeOpml = await loadWriter();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([writeOpml(follows, categories)], { type: 'text/x-opml' }));
    link.download = 'frontpage.opml';
    link.click();
    URL.revokeObjectURL(link.href);
    toast({ title: t('opml.saved'), tone: 'success' });
  };
  const handleCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    if (name) addCategory({ name, position: categories.length });
    event.currentTarget.reset();
  };

  return (
    <div className="feeds">
      <h1 className="page-title">{t('nav.manage')}</h1>
      <AddFeed />
      <div className="feeds-bar">
        <ul aria-label={t('health.name')} className="healths">
          {HEALTHS.map((health) => (
            <Conditional.If key={health} condition={healths.includes(health)}>
              <li className={`is-${health}`}>
                <strong>{healths.filter((each) => each === health).length}</strong> {t(`health.${health}`)}
              </li>
            </Conditional.If>
          ))}
        </ul>
        <label className="flex items-center gap-2">
          {t('every.name')}
          <select value={prefs.every} onChange={({ target }) => setPrefs({ ...prefs, every: Number(target.value) })} className="field">
            {INTERVALS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {t(`every.${minutes}`)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => setIsImporting(true)} className="btn is-quiet">
          <FileUp aria-hidden className="size-4" />
          {t('opml.in')}
        </button>
        <button type="button" disabled={!follows.length} onClick={() => void handleExport()} className="btn is-quiet">
          <FileDown aria-hidden className="size-4" />
          {t('opml.out')}
        </button>
      </div>
      {categories.map((category, index) => {
        const inside = follows.filter((follow) => follow.category === category.id);
        return (
          <section key={category.id} aria-label={category.name}>
            <CategoryHead category={category} index={index} />
            <Conditional>
              <Conditional.If condition={inside.length > 0}>
                <ul>
                  {inside.map((follow) => (
                    <FeedRow key={follow.id} follow={follow} />
                  ))}
                </ul>
              </Conditional.If>
              <Conditional.Else>
                <p className="text-fg-muted py-4">{t('categoryEmpty')}</p>
              </Conditional.Else>
            </Conditional>
          </section>
        );
      })}
      <Conditional.If condition={loose.length > 0}>
        <section aria-label={t('uncategorized')}>
          <h2 className="category-head">{t('uncategorized')}</h2>
          <ul>
            {loose.map((follow) => (
              <FeedRow key={follow.id} follow={follow} />
            ))}
          </ul>
        </section>
      </Conditional.If>
      <form onSubmit={handleCategory} className="mt-8 flex max-w-md gap-2">
        <input name="name" dir="auto" maxLength={40} aria-label={t('newCategory')} placeholder={t('newCategory')} className="field grow" />
        <button type="submit" className="btn is-quiet">
          {t('make')}
        </button>
      </form>
      <section className="mt-16">
        <h2 className="section-title">{t('packs.title')}</h2>
        <Packs />
      </section>
      <OpmlDialog open={isImporting} onClose={() => setIsImporting(false)} />
    </div>
  );
}

const FeedsPage = () => (
  <Shell>
    <Feeds />
  </Shell>
);

export default FeedsPage;
