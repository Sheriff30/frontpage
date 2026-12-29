import { type FC, useState } from 'react';

import { Conditional } from '@components/utils';

/** A picture from somebody else's site. One that doesn't come leaves no hole. */
export const StoryImage: FC<{ src: string; className?: string }> = ({ src, className }) => {
  const [isBroken, setIsBroken] = useState(false);
  return (
    <Conditional.If condition={!isBroken}>
      <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className={className} onError={() => setIsBroken(true)} />
    </Conditional.If>
  );
};
