/** One story, as the server hands it on (api/feed.ts). */
export type FeedItem = {
  key: string;
  url: string;
  title: string;
  excerpt: string;
  html: string;
  author: string;
  date: string | null;
  image: string;
};
export type ParsedFeed = { title: string; description: string; site: string; items: FeedItem[] };
export type Reason = 'address' | 'missing' | 'refused' | 'broken' | 'slow' | 'unreachable' | 'notFeed' | 'tooBig';
export type FeedAnswer = { state: 'ok'; url: string; feed: ParsedFeed } | { state: 'error'; reason: Reason };

/** What this browser knows of a feed: everything it has seen in it lately, and how the last tries went. */
export type KeptItem = FeedItem & {
  /** When it first turned up here. Zero for what was already there on the first look. */
  found: number;
  /** When it is from: its own date, or the day it was found. */
  at: number;
};
export type FeedPage = { items: KeptItem[]; description: string; readAt: number; triedAt: number; failures: number; reason: Reason | null };

export type Category = { id: string; name: string; position: number };
export type Follow = { id: string; category: string | null; url: string; site: string; title: string; readUntil: string };
export type Mark = { feed: string; key: string; isRead: boolean };
export type Saved = Omit<FeedItem, 'html' | 'date'> & { id: string; source: string; date: string | null; savedAt: string };
export type Layout = 'list' | 'compact' | 'cards' | 'columns';
export type Face = 'serif' | 'georgia' | 'sans';
export type Prefs = {
  layout: Layout;
  unreadOnly: boolean;
  /** Minutes between looks. Zero: only when asked. */
  every: number;
  face: Face;
  size: number;
  width: number;
};
export type Desk = { categories: Category[]; follows: Follow[]; marks: Mark[]; saved: Saved[]; prefs: Prefs };
export type NewFollow = { url: string; site: string; title: string; category: string };

export type Health = 'waiting' | 'fine' | 'quiet' | 'failing' | 'gone';
export type StoryRef = { feed: string; key: string };
/** A story on the screen. */
export type Story = KeptItem &
  StoryRef & {
    id: string;
    source: string;
    category: string | null;
    isRead: boolean;
    isSaved: boolean;
    /** The same article in the other feeds that have it, and whether this is one of those. */
    twins: StoryRef[];
    alsoIn: string[];
    isTwin: boolean;
  };
export type FrontPage = {
  lead: Story | null;
  sections: { category: string | null; stories: Story[] }[];
  briefs: Story[];
  total: number;
  sources: number;
};
export type OpmlFeed = NewFollow;
