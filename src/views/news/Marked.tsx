import type { FC } from 'react';

import { Conditional } from '@components/utils';

import { piecesOf } from '@utils';

/** A text with the words that were looked for marked in it. */
export const Marked: FC<{ text: string; words: string[] }> = ({ text, words }) => (
  <>
    {piecesOf(text, words).map((piece, index) => (
      <Conditional key={index}>
        <Conditional.If condition={piece.isFound}>
          <mark>{piece.text}</mark>
        </Conditional.If>
        <Conditional.Else>{piece.text}</Conditional.Else>
      </Conditional>
    ))}
  </>
);
