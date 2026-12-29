import { useAppTranslation } from '@hooks/shared';

import { useFormats } from '@views/shell';
import { DAY } from '@constants';

/** "2 hours ago" for this week, a date for before. */
export const useWhen = () => {
  const { t } = useAppTranslation('frontpage');
  const formats = useFormats();
  return {
    ago: (at: number, now: number) =>
      now - at < 60_000 ? t('now') : now - at < 7 * DAY ? formats.ago(new Date(at).toISOString(), now) : formats.date(at, 'short'),
    whole: (at: number) => formats.date(at, 'moment'),
    /** The heading over a day in the list. */
    day: (at: number, now: number) => {
      const from = new Date(now).setHours(0, 0, 0, 0);
      return at >= from ? t('todayDay') : at >= from - DAY ? t('yesterday') : formats.date(at);
    },
  };
};
