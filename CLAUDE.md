# Frontpage

Every blog, newsletter and changelog you follow, on one calm front page. The rules in the parent folder's `CLAUDE.md` apply. This file adds what is specific to this app and wins where the two differ.

- **Look:** a tool in Inter, a newspaper in Newsreader. Rules and white space, no cards. Tokens and layout are in `src/app-config/frontpage.css`
- **`storiesOf()`** (`src/lib/utils/frontpage.ts`) turns feeds and marks into what the screen shows; `frontPageOf()` picks the page
- **Guests:** `asSomebody()` gives the database as whoever is signed in, or as a guest made on the spot. Signing up turns the guest into an account with everything in it
- **Text:** `src/locales/<language>/frontpage.json`, English and Egyptian Arabic. Change both together
- **Database:** the `frontpage` schema of the shared `portfolio` project
