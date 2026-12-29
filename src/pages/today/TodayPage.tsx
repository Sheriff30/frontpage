import { type FC, useState } from 'react';

import { Skeleton } from '@components/ui';
import { EmptyState } from '@components/shared';
import { Conditional } from '@components/utils';

import type { Story } from '@app-types';

import { KitLink, useKitNavigate } from '@contexts';
import { useAppTranslation } from '@hooks/shared';

import { Packs, Shell, StoryImage, useNews, useReading, useWhen } from '@views/news';
import { useFormats } from '@views/shell';
import { DAY } from '@constants';
import { cn, frontPageOf } from '@utils';

import { CheckCheck } from 'lucide-react';

const EDITIONS = { day: 1, week: 7 } as const;
type Edition = keyof typeof EDITIONS;
const THIN = 6;

const Piece: FC<{ story: Story; isLead?: boolean; hasImage?: boolean }> = ({ story, isLead, hasImage }) => {
  const { t } = useAppTranslation('frontpage');
  const when = useWhen();
  const navigate = useKitNavigate();
  const { now } = useNews();
  const { setIsRead } = useReading();
  const { id, title, excerpt, source, at, image, alsoIn, isRead } = story;
  const Heading = isLead ? 'h2' : 'h3';
  const handleOpen = () => {
    setIsRead(story, true);
    navigate(`/read?story=${encodeURIComponent(id)}`);
  };
  return (
    <article className={cn('piece', isLead && 'is-lead', isRead && 'is-read')}>
      <Conditional.If condition={!!hasImage && !!image}>
        <StoryImage key={image} src={image} />
      </Conditional.If>
      <Heading dir="auto">
        <button type="button" onClick={handleOpen}>
          {title}
        </button>
      </Heading>
      <p className="piece-from">
        <bdi>{source}</bdi>
        {t('comma')}
        {when.ago(at, now)}
      </p>
      <Conditional.If condition={!!excerpt}>
        <p dir="auto" className="piece-text">
          {excerpt}
        </p>
      </Conditional.If>
      <Conditional.If condition={alsoIn.length > 0}>
        <p className="piece-from">{t('alsoIn', { names: alsoIn.join(t('comma')) })}</p>
      </Conditional.If>
    </article>
  );
};

function Today() {
  const { t } = useAppTranslation('frontpage');
  const formats = useFormats();
  const { desk, stories, now, waiting } = useNews();
  const { readAll } = useReading();
  const [opened] = useState(now);
  const [chosen, setChosen] = useState<Edition | null>(null);
  const day = frontPageOf(stories, desk.categories, opened - DAY, now);
  // A thin day is no page: until somebody asks for it, the week is shown instead.
  const edition: Edition = chosen ?? (day.total >= THIN ? 'day' : 'week');
  const { lead, sections, briefs, total, sources } =
    edition === 'day' ? day : frontPageOf(stories, desk.categories, opened - EDITIONS.week * DAY, now);

  if (!desk.follows.length)
    return (
      <div className="welcome">
        <h1 className="page-title">{t('welcome.title')}</h1>
        <p>{t('welcome.text')}</p>
        <Packs />
        <p>
          <KitLink href="/feeds" className="link">
            {t('welcome.other')}
          </KitLink>
        </p>
      </div>
    );

  return (
    <div className="edition">
      <header className="edition-head">
        <h1>{formats.date(now)}</h1>
        <p>{t('today.sum', { count: total, sources })}</p>
        <div role="group" aria-label={t('today.edition')} className="switch-row">
          {(Object.keys(EDITIONS) as Edition[]).map((each) => (
            <button key={each} type="button" aria-pressed={edition === each} onClick={() => setChosen(each)}>
              {t(`today.${each}`)}
            </button>
          ))}
        </div>
      </header>
      <Conditional>
        <Conditional.If condition={!lead && waiting > 0}>
          <div className="space-y-4 py-10">
            <Skeleton className="h-16 w-4/5" />
            <Skeleton className="h-16 w-3/5" />
            <Skeleton className="h-32 w-full" />
          </div>
        </Conditional.If>
        <Conditional.If condition={!lead}>
          <EmptyState titleAs="h2" title={t('today.none')} description={t('today.noneHint')} />
        </Conditional.If>
        <Conditional.Else>
          <div className="edition-top">
            <Piece story={lead ?? stories[0]} isLead hasImage />
            <aside aria-labelledby="briefs" className="briefs">
              <h2 id="briefs">{t('today.briefs')}</h2>
              {briefs.map((story) => (
                <Piece key={story.id} story={story} />
              ))}
            </aside>
          </div>
          {sections.map(({ category, stories: own }) => (
            <section
              key={category}
              aria-label={desk.categories.find(({ id }) => id === category)?.name ?? t('uncategorized')}
              className="edition-part"
            >
              <h2>
                <KitLink href={`/read?category=${category ?? 'none'}`}>
                  <bdi>{desk.categories.find(({ id }) => id === category)?.name ?? t('uncategorized')}</bdi>
                </KitLink>
              </h2>
              <div>
                {own.map((story, index) => (
                  <Piece key={story.id} story={story} hasImage={index === 0} />
                ))}
              </div>
            </section>
          ))}
          <footer className="edition-end">
            <p>{t('today.end')}</p>
            <button type="button" onClick={() => readAll(desk.follows)} className="btn">
              <CheckCheck aria-hidden className="size-4.5" />
              {t('today.finish')}
            </button>
            <KitLink href="/read" className="link">
              {t('today.more')}
            </KitLink>
          </footer>
        </Conditional.Else>
      </Conditional>
    </div>
  );
}

const TodayPage = () => (
  <Shell>
    <Today />
  </Shell>
);

export default TodayPage;
