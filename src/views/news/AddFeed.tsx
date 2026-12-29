import { type FC, type FormEvent, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { Spinner } from '@components/ui';
import { Conditional } from '@components/utils';

import type { FeedAnswer, Reason } from '@app-types';

import { useAppTranslation, useToast } from '@hooks/shared';

import { readFeed } from '@api/handlers';
import { useFollow } from '@hooks/mutations';
import { feedKey } from '@hooks/queries';
import { feedStore, mergePage } from '@utils';

import { Plus } from 'lucide-react';

import { SourceMark } from './SourceMark';
import { useNews } from './NewsContext';

type Found = Extract<FeedAnswer, { state: 'ok' }>;

/** An address in, a feed out: shown first, with what it last wrote, and followed on a second press. */
export const AddFeed: FC = () => {
  const { t } = useAppTranslation('frontpage');
  const { toast } = useToast();
  const { desk } = useNews();
  const queryClient = useQueryClient();
  const { mutate: follow, isPending } = useFollow();
  const [url, setUrl] = useState('');
  const [isLooking, setIsLooking] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState<Reason | 'known' | null>(null);

  const handleLook = async (event: FormEvent) => {
    event.preventDefault();
    if (!url.trim() || isLooking) return;
    setIsLooking(true);
    setProblem(null);
    setFound(null);
    const answer = await readFeed(url.trim());
    setIsLooking(false);
    if (answer.state === 'error') setProblem(answer.reason);
    else if (desk.follows.some((each) => each.url === answer.url)) setProblem('known');
    else setFound(answer);
  };
  const handleFollow = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!found) return;
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim() || found.feed.title;
    // What was just read needn't be read again.
    const page = mergePage(undefined, found.feed, Date.now());
    queryClient.setQueryData(feedKey(found.url), page);
    void feedStore.write(found.url, page);
    const done = () => {
      toast({ title: t('add.done', { title }), tone: 'success' });
      setFound(null);
      setUrl('');
    };
    follow([{ url: found.url, site: found.feed.site, title, category: String(form.get('category') ?? '') }], { onSuccess: done });
  };

  return (
    <section aria-labelledby="add" className="add">
      <h2 id="add">{t('add.title')}</h2>
      <form onSubmit={(event) => void handleLook(event)} className="flex gap-2">
        <input
          id="add-url"
          type="text"
          inputMode="url"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          value={url}
          aria-label={t('add.label')}
          aria-describedby="add-problem"
          placeholder={t('add.hint')}
          onChange={({ target }) => setUrl(target.value)}
          className="field grow"
        />
        <button type="submit" disabled={isLooking || !url.trim()} className="btn">
          <Conditional.If condition={isLooking}>
            <Spinner size="sm" />
          </Conditional.If>
          {t('add.look')}
        </button>
      </form>
      <p id="add-problem" role="alert" className="text-danger mt-2">
        {problem ? t(`problems.${problem}`) : ''}
      </p>
      <Conditional.If condition={!!found}>
        <form onSubmit={handleFollow} className="add-found">
          <div className="flex items-start gap-3">
            <SourceMark title={found?.feed.title ?? ''} site={found?.feed.site ?? ''} className="is-big" />
            <div className="min-w-0 grow">
              <input
                name="title"
                dir="auto"
                defaultValue={found?.feed.title}
                maxLength={120}
                aria-label={t('add.name')}
                className="field w-full font-semibold"
              />
              <p dir="auto" className="text-fg-muted mt-2">
                {found?.feed.description}
              </p>
            </div>
          </div>
          <ul className="add-latest">
            {found?.feed.items.slice(0, 3).map(({ key, title }) => (
              <li key={key} dir="auto">
                {title}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              {t('category')}
              <input name="category" list="categories" dir="auto" maxLength={40} placeholder={t('uncategorized')} className="field w-48" />
            </label>
            <datalist id="categories">
              {desk.categories.map(({ id, name }) => (
                <option key={id} value={name} />
              ))}
            </datalist>
            <button type="submit" disabled={isPending} className="btn">
              <Plus aria-hidden className="size-4" />
              {t('add.follow')}
            </button>
          </div>
        </form>
      </Conditional.If>
    </section>
  );
};
