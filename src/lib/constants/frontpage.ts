import type { Face, Layout, NewFollow, Prefs } from '@app-types';

import packs from './packs.json';

export const LAYOUTS: Layout[] = ['list', 'compact', 'cards', 'columns'];
export const FACES: Face[] = ['serif', 'georgia', 'sans'];
export const SIZES_MAX = 5;
export const WIDTHS_MAX = 3;
export const INTERVALS = [15, 30, 60, 0];
export const FIRST_PREFS: Prefs = { layout: 'list', unreadOnly: false, every: 30, face: 'serif', size: 2, width: 1 };

/** How many stories of one feed are remembered: enough for a month of most, a day of some. */
export const KEPT_MAX = 120;
/** A feed with nothing new for this long is quiet. Not dead: some people write twice a year. */
export const QUIET_DAYS = 30;
export const STORIES_STEP = 40;
export const FOLLOWS_MAX = 300;
export const DAY = 86_400_000;

export type Pack = { name: string; ar: string; feeds: NewFollow[] };
/** Good company to start with, by subject. */
export const PACKS: Pack[] = packs;
