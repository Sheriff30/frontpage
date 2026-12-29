import { type ChangeEvent, type FC, useState } from 'react';

import { Dialog } from '@components/ui';
import { Conditional } from '@components/utils';

import { useAppTranslation } from '@hooks/shared';

import { FOLLOWS_MAX } from '@constants';
import { useFollow } from '@hooks/mutations';

import { FileUp } from 'lucide-react';

import type { OpmlFile } from './opml';
import { useNews } from './NewsContext';

const plainUrl = (url: string) =>
  url
    .toLowerCase()
    .replace(/^https?:/, '')
    .replace(/\/$/, '');

/** The feeds another reader gave out: looked at first, brought in on a second press. */
export const OpmlDialog: FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { t } = useAppTranslation('frontpage');
  const { desk } = useNews();
  const { mutate: follow, isPending } = useFollow();
  const [file, setFile] = useState<OpmlFile | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const known = new Set(desk.follows.map(({ url }) => plainUrl(url)));
  const fresh = file?.feeds.filter(({ url }) => !known.has(plainUrl(url))) ?? [];
  const repeats = (file?.repeats ?? 0) + (file?.feeds.length ?? 0) - fresh.length;
  const isTooMany = desk.follows.length + fresh.length > FOLLOWS_MAX;

  const handleClose = () => {
    onClose();
    setFile(null);
    setDone(null);
    setIsWrong(false);
  };
  const handleFile = async ({ target }: ChangeEvent<HTMLInputElement>) => {
    const [chosen] = target.files ?? [];
    target.value = '';
    if (!chosen) return;
    const { readOpml } = await import('./opml');
    const read = readOpml(await chosen.text());
    setFile(read);
    setIsWrong(!read);
    setDone(null);
  };
  const handleBring = () => follow(fresh, { onSuccess: setDone });

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <Dialog.Content size="lg" title={t('opml.title')} description={t('opml.text')}>
        <Conditional>
          <Conditional.If condition={done !== null}>
            <p role="status" className="py-6 text-lg font-semibold">
              {t('opml.done', { count: done ?? 0 })} {t('opml.repeats', { count: repeats })}
            </p>
          </Conditional.If>
          <Conditional.Else>
            <label className="drop">
              <FileUp aria-hidden className="size-5" />
              {t(file ? 'opml.other' : 'opml.pick')}
              <input
                type="file"
                accept=".opml,.xml,text/xml,application/xml,text/x-opml"
                onChange={(event) => void handleFile(event)}
                className="sr-only"
              />
            </label>
            <p role="alert" className="text-danger mt-2">
              {isWrong ? t('opml.bad') : ''}
              {isTooMany ? t('opml.big', { count: FOLLOWS_MAX }) : ''}
            </p>
            <Conditional.If condition={!!file}>
              <p className="font-semibold">
                {t('opml.found', { count: fresh.length })} {t('opml.repeats', { count: repeats })}
              </p>
              <ul className="opml-list">
                {fresh.map(({ url, title, category }) => (
                  <li key={url}>
                    <bdi className="min-w-0 grow truncate">{title || url}</bdi>
                    <bdi className="text-fg-muted shrink-0">{category || t('uncategorized')}</bdi>
                  </li>
                ))}
              </ul>
            </Conditional.If>
          </Conditional.Else>
        </Conditional>
        <Dialog.Footer>
          <Conditional>
            <Conditional.If condition={done !== null}>
              <button type="button" onClick={handleClose} className="btn">
                {t('opml.see')}
              </button>
            </Conditional.If>
            <Conditional.Else>
              <button type="button" disabled={!fresh.length || isPending || isTooMany} onClick={handleBring} className="btn">
                {t('opml.go', { count: fresh.length })}
              </button>
            </Conditional.Else>
          </Conditional>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  );
};
