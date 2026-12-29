import type { FC } from 'react';

import { useAppTranslation } from '@hooks/shared';

export const Brand: FC = () => {
  const { t } = useAppTranslation('frontpage');
  return (
    <span className="brand">
      <img src="/favicon.svg" alt="" width={28} height={28} />
      <span className="max-sm:sr-only">{t('brand')}</span>
    </span>
  );
};
