import type { FC } from 'react';

import { Dialog } from '@components/ui';

import { useAppTranslation } from '@hooks/shared';

const KEYS = [
  { keys: ['J', 'K'], name: 'move' },
  { keys: ['Enter'], name: 'open' },
  { keys: ['V'], name: 'original' },
  { keys: ['M'], name: 'read' },
  { keys: ['S'], name: 'save' },
  { keys: ['Shift', 'A'], name: 'readAll' },
  { keys: ['R'], name: 'refresh' },
  { keys: ['1', '2', '3', '4'], name: 'layout' },
  { keys: ['/'], name: 'search' },
  { keys: ['G', 'T'], name: 'today' },
  { keys: ['G', 'H'], name: 'all' },
  { keys: ['G', 'S'], name: 'saved' },
  { keys: ['G', 'F'], name: 'feeds' },
  { keys: ['Ctrl', 'K'], name: 'palette' },
  { keys: ['Esc'], name: 'close' },
  { keys: ['?'], name: 'help' },
] as const;

export const KeysDialog: FC<{ open: boolean; onOpenChange: (open: boolean) => void }> = ({ open, onOpenChange }) => {
  const { t } = useAppTranslation('frontpage');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Dialog.Content size="lg" title={t('keys.title')}>
        <dl className="keys">
          {KEYS.map(({ keys, name }) => (
            <div key={name}>
              <dt dir="ltr">
                {keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </dt>
              <dd>{t(`keys.${name}`)}</dd>
            </div>
          ))}
        </dl>
      </Dialog.Content>
    </Dialog>
  );
};
