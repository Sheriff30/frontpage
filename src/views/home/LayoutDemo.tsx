import { type FC, useState } from 'react';

import type { Layout } from '@app-types';

import { useAppTranslation } from '@hooks/shared';

import { LAYOUTS } from '@constants';
import { cn } from '@utils';

type Line = { source: string; title: string; text: string };

/** The same six stories, four ways. The press is the explanation. */
export const LayoutDemo: FC = () => {
  const { t } = useAppTranslation('frontpage');
  const [layout, setLayout] = useState<Layout>('list');
  const lines = Object.values(t('demo', { returnObjects: true })) as Line[];
  return (
    <div className="demo">
      <div role="group" aria-label={t('layouts.name')} className="switch-row">
        {LAYOUTS.map((each) => (
          <button key={each} type="button" aria-pressed={layout === each} onClick={() => setLayout(each)}>
            {t(`layouts.${each}`)}
          </button>
        ))}
      </div>
      <ul className={cn('demo-list', `is-${layout}`)}>
        {lines.map(({ source, title, text }, index) => (
          <li key={title} className={`hue-${index % 3}`}>
            <span aria-hidden />
            <p>{source}</p>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
};
