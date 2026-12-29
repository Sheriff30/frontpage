-- Frontpage: what a person follows, and what they have done with it. What the feeds say is not here: it is public, it is
-- kept at the edge for everybody at once, and in each browser for its own.
create schema if not exists frontpage;
grant usage on schema frontpage to anon, authenticated;

create table frontpage.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index on frontpage.categories (user_id, lower(name));
create table frontpage.feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category uuid references frontpage.categories on delete set null,
  url text not null check (url ~ '^https?://' and char_length(url) <= 2000),
  site text not null default '' check (site = '' or (site ~ '^https?://' and char_length(site) <= 2000)),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- Everything up to here is read, so that a year of reading is one date and not ten thousand rows.
  read_until timestamptz not null default now() - interval '7 days',
  created_at timestamptz not null default now(),
  unique (user_id, url)
);
create index on frontpage.feeds (category);
-- The exceptions to that date: read since, or put back to unread.
create table frontpage.marks (
  feed uuid not null references frontpage.feeds on delete cascade,
  key text not null check (char_length(key) between 1 and 500),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  is_read boolean not null,
  marked_at timestamptz not null default now(),
  primary key (feed, key)
);
create index on frontpage.marks (user_id, marked_at desc);
-- A saved article is a copy: feeds drop what is old, and people unfollow.
create table frontpage.saved (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null check (char_length(key) between 1 and 500),
  url text not null check (url = '' or (url ~ '^https?://' and char_length(url) <= 2000)),
  title text not null check (char_length(title) between 1 and 300),
  source text not null check (char_length(source) <= 120),
  excerpt text not null default '' check (char_length(excerpt) <= 400),
  author text not null default '' check (char_length(author) <= 120),
  image text not null default '' check (image = '' or (image ~ '^https?://' and char_length(image) <= 2000)),
  html text not null default '' check (char_length(html) <= 200000),
  published_at timestamptz,
  saved_at timestamptz not null default now(),
  unique (user_id, key)
);
create table frontpage.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  prefs jsonb not null default '{}' check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 2000)
);

alter table frontpage.categories enable row level security;
alter table frontpage.feeds enable row level security;
alter table frontpage.marks enable row level security;
alter table frontpage.saved enable row level security;
alter table frontpage.settings enable row level security;
create policy "own categories" on frontpage.categories to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own feeds" on frontpage.feeds to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (category is null or exists (select 1 from frontpage.categories c where c.id = category and c.user_id = (select auth.uid()))));
create policy "own marks" on frontpage.marks to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from frontpage.feeds f where f.id = feed and f.user_id = (select auth.uid())));
create policy "own saved" on frontpage.saved to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own settings" on frontpage.settings to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on frontpage.categories, frontpage.feeds, frontpage.marks, frontpage.saved to authenticated;
grant insert (id, name, position), update (name, position) on frontpage.categories to authenticated;
grant insert (id, category, url, site, title), update (category, url, site, title) on frontpage.feeds to authenticated;
grant insert (feed, key, is_read), update (feed, key, is_read) on frontpage.marks to authenticated;
grant insert (id, key, url, title, source, excerpt, author, image, html, published_at) on frontpage.saved to authenticated;
grant select, insert (user_id, prefs), update (user_id, prefs) on frontpage.settings to authenticated;

create function frontpage.not_too_many() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('frontpage.' || new.user_id, 0));
  if tg_table_name = 'feeds' and (select count(*) from frontpage.feeds where user_id = new.user_id) >= 300 then raise exception 'full' using errcode = 'P0001'; end if;
  if tg_table_name = 'categories' and (select count(*) from frontpage.categories where user_id = new.user_id) >= 60 then raise exception 'full' using errcode = 'P0001'; end if;
  if tg_table_name = 'saved' and (select count(*) from frontpage.saved where user_id = new.user_id) >= 2000 then raise exception 'full' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger not_too_many before insert on frontpage.feeds for each row execute function frontpage.not_too_many();
create trigger not_too_many before insert on frontpage.categories for each row execute function frontpage.not_too_many();
create trigger not_too_many before insert on frontpage.saved for each row execute function frontpage.not_too_many();

-- Everything read, up to a moment; or, the other way, back to exactly how it was.
create function frontpage.set_read(p_feeds jsonb, p_marks jsonb default '[]') returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'signed out' using errcode = '42501'; end if;
  if jsonb_array_length(p_feeds) > 300 or jsonb_array_length(p_marks) > 5000 then raise exception 'too many' using errcode = 'P0001'; end if;
  update frontpage.feeds f set read_until = least(p."readUntil", now())
  from jsonb_to_recordset(p_feeds) p(id uuid, "readUntil" timestamptz) where f.id = p.id and f.user_id = v_user;
  delete from frontpage.marks m using jsonb_to_recordset(p_feeds) p(id uuid) where m.feed = p.id and m.user_id = v_user;
  insert into frontpage.marks (feed, key, user_id, is_read)
  select m.feed, m.key, v_user, m."isRead" from jsonb_to_recordset(p_marks) m(feed uuid, key text, "isRead" boolean)
  join frontpage.feeds f on f.id = m.feed and f.user_id = v_user on conflict do nothing;
end $$;

-- Many feeds at once, each in its category by name, made if it isn't there. Returns how many were new.
create function frontpage.follow(p_feeds jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
begin
  if v_user is null then raise exception 'signed out' using errcode = '42501'; end if;
  if jsonb_array_length(p_feeds) > 300 then raise exception 'too many' using errcode = 'P0001'; end if;
  insert into frontpage.categories (user_id, name, position)
  select v_user, n, coalesce((select max(position) from frontpage.categories where user_id = v_user), -1) + row_number() over (order by at)
  from (select distinct on (lower(btrim(p.category))) left(btrim(p.category), 40) n, p.at from (select x ->> 'category' category, at from jsonb_array_elements(p_feeds) with ordinality y(x, at)) p
        where coalesce(btrim(p.category), '') <> '' order by lower(btrim(p.category)), p.at) z
  on conflict do nothing;
  insert into frontpage.feeds (user_id, url, site, title, category)
  select v_user, p.url, case when p.site ~ '^https?://' then p.site else '' end, left(coalesce(nullif(btrim(p.title), ''), regexp_replace(p.url, '^https?://(www\.)?([^/]+).*$', '\2')), 120),
    (select c.id from frontpage.categories c where c.user_id = v_user and lower(c.name) = lower(left(btrim(p.category), 40)))
  from jsonb_to_recordset(p_feeds) p(url text, site text, title text, category text) where p.url ~ '^https?://'
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- The first visit. A guest finds a desk that is already set; somebody with an account chooses for themselves.
create function frontpage.start(p_lang text) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'signed out' using errcode = '42501'; end if;
  insert into frontpage.settings (user_id) values (v_user) on conflict do nothing;
  if not found or not coalesce((select is_anonymous from auth.users where id = v_user), false) then return; end if;
  perform frontpage.follow((select jsonb_agg(jsonb_build_object('title', title, 'url', url, 'site', site, 'category', case when p_lang = 'ar' then ar else en end) order by at) from (values
    (0, 'Frontend', 'واجهات', 'CSS-Tricks', 'https://css-tricks.com/feed/', 'https://css-tricks.com/'),
    (1, 'Frontend', 'واجهات', 'Smashing Magazine', 'https://www.smashingmagazine.com/feed/', 'https://www.smashingmagazine.com/'),
    (2, 'Frontend', 'واجهات', 'Josh W. Comeau', 'https://www.joshwcomeau.com/rss.xml', 'https://www.joshwcomeau.com/'),
    (3, 'Frontend', 'واجهات', 'Kent C. Dodds', 'https://kentcdodds.com/blog/rss.xml', 'https://kentcdodds.com/'),
    (4, 'Frontend', 'واجهات', 'web.dev', 'https://web.dev/feed.xml', 'https://web.dev/'),
    (5, 'Frontend', 'واجهات', 'MDN Blog', 'https://developer.mozilla.org/en-US/blog/rss.xml', 'https://developer.mozilla.org/en-US/blog/'),
    (6, 'Design', 'تصميم', 'Sidebar.io', 'https://sidebar.io/feed.xml', 'https://sidebar.io/'),
    (7, 'Design', 'تصميم', 'Nielsen Norman Group', 'https://www.nngroup.com/feed/rss/', 'https://www.nngroup.com/'),
    (8, 'Design', 'تصميم', 'Figma Blog', 'https://www.figma.com/blog/feed/', 'https://www.figma.com/blog/'),
    (9, 'Design', 'تصميم', 'A List Apart', 'https://alistapart.com/main/feed/', 'https://alistapart.com/'),
    (10, 'Design', 'تصميم', 'UX Collective', 'https://uxdesign.cc/feed', 'https://uxdesign.cc/'),
    (11, 'Backend & DevOps', 'سيرفرات', 'Cloudflare Blog', 'https://blog.cloudflare.com/rss/', 'https://blog.cloudflare.com/'),
    (12, 'Backend & DevOps', 'سيرفرات', 'Vercel Blog', 'https://vercel.com/atom', 'https://vercel.com/blog'),
    (13, 'Backend & DevOps', 'سيرفرات', 'The GitHub Blog', 'https://github.blog/feed/', 'https://github.blog/'),
    (14, 'Backend & DevOps', 'سيرفرات', 'Netlify Blog', 'https://www.netlify.com/blog/index.xml', 'https://www.netlify.com/blog/'),
    (15, 'General Tech', 'تقنية', 'The Pragmatic Engineer', 'https://blog.pragmaticengineer.com/rss/', 'https://blog.pragmaticengineer.com/'),
    (16, 'General Tech', 'تقنية', 'Hacker News Best', 'https://hnrss.org/best', 'https://news.ycombinator.com/'),
    (17, 'AI & ML', 'ذكاء اصطناعي', 'Simon Willison''s Weblog', 'https://simonwillison.net/atom/everything/', 'https://simonwillison.net/'),
    (18, 'AI & ML', 'ذكاء اصطناعي', 'Hugging Face Blog', 'https://huggingface.co/blog/feed.xml', 'https://huggingface.co/blog')
  ) s(at, en, ar, title, url, site)));
end $$;
revoke all on function frontpage.start(text), frontpage.follow(jsonb), frontpage.set_read(jsonb, jsonb), frontpage.not_too_many() from public, anon;
grant execute on function frontpage.start(text), frontpage.follow(jsonb), frontpage.set_read(jsonb, jsonb) to authenticated;
