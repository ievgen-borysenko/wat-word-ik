import { Fragment } from 'preact';
import type { Lang } from '../engine/types';
import { namePieces } from './nameBreaks';

/**
 * A profession's name in a small place, under a door or on a card (`cls` styles it). Long
 * words may break at their break points (nameBreaks.ts), with a hyphen drawn by CSS
 * (.shy::before is a soft hyphen), so the text itself has no soft hyphens: the accessible
 * name, copy and search see the plain words.
 */
export function ProfessionName({ name, lang, cls }: { name: string; lang: Lang; cls: string }) {
  return (
    <span class={cls}>
      {namePieces(name, lang).map((piece, i) => (
        <Fragment key={i}>
          {i > 0 && <span class="shy" />}
          {piece}
        </Fragment>
      ))}
    </span>
  );
}
