import { type FC, useState } from 'react';

import { Conditional } from '@components/utils';

import { cn, hostOf, hueOf } from '@utils';

/** The letter of a feed in its own colour, with the site's own icon over it once that has come. */
export const SourceMark: FC<{ title: string; site: string; className?: string }> = ({ title, site, className }) => {
  const host = hostOf(site);
  const [isBroken, setIsBroken] = useState(false);
  return (
    <span aria-hidden className={cn('source-mark', `hue-${hueOf(title)}`, className)}>
      {[...title.trim()][0]?.toUpperCase()}
      <Conditional.If condition={!!host && !isBroken}>
        <img
          src={`https://icons.duckduckgo.com/ip3/${host}.ico`}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setIsBroken(true)}
        />
      </Conditional.If>
    </span>
  );
};
