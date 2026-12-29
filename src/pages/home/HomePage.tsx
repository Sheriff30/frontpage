import { useState } from 'react';

import { KitLink } from '@contexts';
import { useAppTranslation, useAuth } from '@hooks/shared';

import { LayoutDemo, LiveStrip } from '@views/home';
import { AccountMenu, MadeBy, useFormats } from '@views/shell';
import { FULL_ROUTES_PATH } from '@routes';

const STORIES = ['readers', 'once', 'quiet'] as const;
const BRIEFS = ['opml', 'keys', 'offline', 'saved', 'health'] as const;

/** The home page of a front page is one. */
function HomePage() {
  const { t } = useAppTranslation('frontpage');
  const formats = useFormats();
  const { isAuthed } = useAuth();
  const [today] = useState(() => new Date());

  return (
    <div className="home">
      <header className="masthead">
        <p>{formats.date(today)}</p>
        <KitLink href="/" className="focus-ring">
          {t('brand')}
        </KitLink>
        <div>
          <KitLink href="/today" className="link from-sm">
            {t(isAuthed ? 'home.yours' : 'home.guest')}
          </KitLink>
          <AccountMenu isCompact className="icon-btn" />
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="home-front">
          <div className="home-lead">
            <h1>{t('home.title')}</h1>
            <p>{t('home.text')}</p>
            <div className="flex flex-wrap gap-3">
              <KitLink href="/today" className="btn is-tall">
                {t(isAuthed ? 'home.yours' : 'home.guest')}
              </KitLink>
              <KitLink href={isAuthed ? '/feeds' : FULL_ROUTES_PATH.AUTH.SIGN_UP} className="btn is-quiet is-tall">
                {t(isAuthed ? 'nav.manage' : 'home.join')}
              </KitLink>
            </div>
          </div>
          <div className="home-side">
            {BRIEFS.map((name) => (
              <article key={name}>
                <h2>{t(`home.${name}`)}</h2>
                <p>{t(`home.${name}Text`)}</p>
              </article>
            ))}
          </div>
          <div className="home-row">
            {STORIES.map((name) => (
              <article key={name}>
                <h2>{t(`home.${name}`)}</h2>
                <p>{t(`home.${name}Text`)}</p>
              </article>
            ))}
          </div>
        </section>
        <LiveStrip />
        <section className="home-demo">
          <h2>{t('home.layouts')}</h2>
          <p>{t('home.layoutsText')}</p>
          <LayoutDemo />
        </section>
        <section className="home-last">
          <h2>{t('home.last')}</h2>
          <KitLink href="/today" className="btn is-tall">
            {t(isAuthed ? 'home.yours' : 'home.guest')}
          </KitLink>
        </section>
      </main>
      <MadeBy className="py-8" />
    </div>
  );
}

export default HomePage;
