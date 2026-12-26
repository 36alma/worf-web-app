'use client';

import {Snowfall} from 'snowfall-dom/react';

/** Only the marked cards hold snow. The mark also makes the library accept them: it skips surfaces this close in color to the page. */
const SNOWY_CARDS = '[data-snow-catch]';

/** Above the cards, below the top bar and the modals (both 50). */
const SNOW_Z_INDEX = 10;

/** How many flakes are in the air at once. */
const FLAKES = {desktop: 30, mobile: 12};

/** Half of the library's own speed. */
const FALL_SPEED = 0.5;

/** In pixels, a fifth of the library's own. A ball that reaches it falls apart: that is added by scripts/patch-snowfall.mjs. */
const LARGEST_SNOWBALL = 28;

const CONFIG = {
  snowball: {maxRadius: LARGEST_SNOWBALL},
  // The library starts with a third of the flakes and adds the rest in minutes. This keeps it even. Not 1: it divides by what is left.
  buildUp: {from: 0.99}
};

/**
 * Falling snow that settles on the cards. With a mouse it rolls into snowballs, and three of them stacked make a snowman.
 * A file of its own because `next/dynamic` cannot load the library directly: that has no export for `require`.
 */
export default function Snow() {
  return (
    <Snowfall
      selector={SNOWY_CARDS}
      zIndex={SNOW_Z_INDEX}
      flakes={FLAKES}
      speed={FALL_SPEED}
      config={CONFIG}
      toggle={false}
      snowman={{laugh: false}}
      // It never starts by itself, only when the user asks for it.
      respectReducedMotion={false}
    />
  );
}
