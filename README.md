# Frontpage

Every blog, newsletter and changelog you follow, on one calm front page.

**Live:** https://frontpage-six-eosin.vercel.app

## What it does

- Today: the last day laid out like a newspaper. What several feeds have leads, rare voices go first, loud ones get no more room than the rest, and it has an end
- Reads RSS 0.9 to 2.0, RSS 1.0 (RDF) and Atom, also broken ones, in old encodings, with dates of every kind; give it a site and it finds the feed
- Four layouts, a reader with your typeface, size and measure, search with the words marked, a command palette and a key for everything
- One story in several feeds is told once, and is read everywhere at once
- OPML in and out, categories, saved stories that outlive their feed, and feeds that say why they fail
- Opens at once from what this browser read last time, without a network too
- A guest starts with nineteen feeds; an account keeps them

## How it is built

- React 19 with the React Compiler, Vite, React Router, TanStack Query
- Supabase for accounts and data. The key in `.env.production` is the project's public one, made to be seen: Row Level Security is what protects the data
- Tailwind CSS 4 and Radix UI, on a component kit with its own checks for contrast, motion and accessibility
- English and Arabic, light and dark
- **`api/feed.ts` is all of the server:** one function that fetches a feed, reads it and answers with the same few fields for every kind. It refuses addresses inside a network where the name becomes an address, follows redirects one checked step at a time, asks "has it changed?" (`ETag`, `Last-Modified`), and stops at ten seconds and eight megabytes
- **The edge does the caching:** an answer is shared by everybody who follows the feed, so a site is asked once in five minutes and not once for each reader
- **Read is a date:** each feed keeps the moment up to which all is read, and only the exceptions are rows. A year of reading stays small, and "mark all as read" is one update that can be undone
- **The database holds what is personal,** never what is public: feeds, marks, saved copies, settings
- **A failed feed takes nothing away:** its last stories stay, and it is tried again after twice as long each time, up to a day
- **Strangers' HTML** is cleaned with DOMPurify and a second pass: no scripts, pixels, share buttons or frames
- **The brief and the palette** are a Frontend Mentor product challenge; the design is our own

## Run it

```bash
pnpm install
cp .env.example .env   # your Supabase project's URL and publishable key
pnpm dev
```

The database is in `supabase/migrations`, in its own schema, `frontpage`: expose it in the project's API settings. Guests need anonymous sign-ins turned on.
