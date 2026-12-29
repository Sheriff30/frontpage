import { lookup } from 'node:dns';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';

import { type Element, isTag } from 'domhandler';
import { decodeHTML } from 'entities';
import { DomUtils, parseDocument } from 'htmlparser2';

/**
 * GET /api/feed?url=… : reads one feed, wherever it is, and answers with the same few fields for all of them.
 * A browser can't do this itself (CORS). The answer is kept at the edge, so a feed is asked for once for everybody
 * who follows it, not once for each. One file, on purpose: this is all of the server there is.
 */

type FeedItem = {
  key: string;
  url: string;
  title: string;
  excerpt: string;
  html: string;
  author: string;
  date: string | null;
  image: string;
};
type Feed = { title: string; description: string; site: string; items: FeedItem[] };
type Reason = 'address' | 'missing' | 'refused' | 'broken' | 'slow' | 'unreachable' | 'notFeed' | 'tooBig';
type Answer = { state: 'ok'; url: string; feed: Feed } | { state: 'error'; reason: Reason };
type Node = ReturnType<typeof parseDocument>['children'][number];

const TIMEOUT = 10_000;
const BYTES_MAX = 8_000_000;
const HOPS_MAX = 5;
const ITEMS_MAX = 60;
/** A function may answer with 4.5 MB: long articles give way to their excerpt before that. */
const HTML_MAX = 200_000;
const HTML_TOTAL = 2_500_000;
const EXCERPT_MAX = 320;
const FEED_TYPES = /^application\/(?:rss|atom|rdf)\+xml/i;

class FeedError extends Error {
  readonly reason: Reason;
  constructor(reason: Reason) {
    super(reason);
    this.reason = reason;
  }
}

// ---------------------------------------------------------------- fetching

/** Addresses inside a network. A reader that fetches what it is given must never be a way in to them. */
const inside = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const)
  inside.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  inside.addSubnet(net, bits, 'ipv6');

export const isInside = (address: string) => {
  const bare = address.replace(/^\[|\]$/g, '');
  const mapped = /^::ffff:(.+)$/i.exec(bare)?.[1];
  if (mapped) return isIP(mapped) === 4 ? inside.check(mapped, 'ipv4') : true;
  const kind = isIP(bare);
  return kind > 0 && inside.check(bare, kind === 6 ? 'ipv6' : 'ipv4');
};

/** Checked where the name turns into an address, so that a name can't change its answer between the look and the call. */
const lookupOutside: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error, []);
    if (!found.length || found.some(({ address }) => isInside(address))) return done(new FeedError('address'), []);
    if (options.all) return done(null, found);
    done(null, found[0].address, found[0].family);
  });

export const addressOf = (text: string) => {
  const url = URL.parse(
    /^[a-z][a-z\d+.-]*:/i.test(text) ? text.replace(/^feed:(?:\/\/)?(?=https?:)/i, '').replace(/^feed:/i, 'https:') : `https://${text}`,
  );
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password || (url.port && !/^(?:80|443|8080|8443)$/.test(url.port)))
    return null;
  if (isInside(url.hostname) || !/\./.test(url.hostname) || /\.(?:local|internal|localhost)$/i.test(url.hostname)) return null;
  url.hash = '';
  return url;
};

const unpack = (body: Buffer, encoding = '') => {
  if (/br/.test(encoding)) return brotliDecompressSync(body, { maxOutputLength: BYTES_MAX });
  if (/gzip/.test(encoding)) return gunzipSync(body, { maxOutputLength: BYTES_MAX });
  if (/deflate/.test(encoding)) return inflateSync(body, { maxOutputLength: BYTES_MAX });
  return body;
};

type Kept = { url: string; body: string; type: string; etag?: string; modified?: string };
/** What this instance read last, to ask "has it changed?" rather than for all of it again. */
const kept = new Map<string, Kept>();
const KEPT_MAX = 60;

const ask = (url: URL, before?: Kept) =>
  new Promise<IncomingMessage>((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).get(
      url,
      {
        lookup: lookupOutside,
        signal: AbortSignal.timeout(TIMEOUT),
        headers: {
          'user-agent': 'Frontpage/1.0 (feed reader)',
          accept:
            'application/atom+xml, application/rss+xml, application/rdf+xml, application/xml;q=0.9, text/xml;q=0.9, text/html;q=0.6, */*;q=0.1',
          'accept-encoding': 'br, gzip, deflate',
          ...(before?.etag && { 'if-none-match': before.etag }),
          ...(before?.modified && { 'if-modified-since': before.modified }),
        },
      },
      resolve,
    );
    request.on('error', reject);
  });

const bodyOf = async (response: IncomingMessage) => {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of response as AsyncIterable<Buffer>) {
    size += part.length;
    if (size > BYTES_MAX) {
      response.destroy();
      throw new FeedError('tooBig');
    }
    parts.push(part);
  }
  return unpack(Buffer.concat(parts), response.headers['content-encoding']);
};

/** The letters a feed is written in: said by its server, by its first line, or neither. */
export const decode = (body: Uint8Array, type = '') => {
  const head = new TextDecoder('latin1').decode(body.subarray(0, 200));
  const label =
    body[0] === 0xef && body[1] === 0xbb
      ? 'utf-8'
      : (/charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /encoding=["']([\w-]+)/i.exec(head)?.[1] ?? 'utf-8');
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
};

const read = async (start: URL): Promise<Kept> => {
  let url = start;
  // Where the feed lives from now on: only as far as every step said "for good".
  let home = start.href;
  let isForGood = true;
  for (let hop = 0; hop <= HOPS_MAX; hop++) {
    const before = kept.get(url.href);
    const response = await ask(url, before);
    const { statusCode: status = 0, headers } = response;
    if (status === 304 && before) {
      response.resume();
      return { ...before, url: home };
    }
    if (status >= 300 && status < 400 && headers.location) {
      response.resume();
      const next = addressOf(new URL(headers.location, url).href);
      if (!next) throw new FeedError('address');
      isForGood &&= status === 301 || status === 308;
      url = next;
      if (isForGood) home = next.href;
      continue;
    }
    if (status !== 200) {
      response.resume();
      throw new FeedError(status === 404 || status === 410 ? 'missing' : status >= 500 ? 'broken' : 'refused');
    }
    const type = headers['content-type'] ?? '';
    const found: Kept = {
      url: home,
      type,
      body: decode(await bodyOf(response), type),
      etag: headers.etag,
      modified: headers['last-modified'],
    };
    if (found.etag || found.modified) {
      if (kept.size >= KEPT_MAX) kept.delete(kept.keys().next().value ?? '');
      kept.set(url.href, found);
    }
    return found;
  }
  throw new FeedError('broken');
};

// ---------------------------------------------------------------- reading

const local = (name: string) => name.toLowerCase();
const childrenOf = (node: Node, ...names: string[]) =>
  ('children' in node ? node.children : []).filter((child): child is Element => isTag(child) && names.includes(local(child.name)));
/** The first of these that says something, in the order they are asked for. */
const textIn = (node: Node, ...names: string[]) => {
  for (const name of names)
    for (const child of childrenOf(node, name)) {
      const text = DomUtils.textContent(child).trim();
      if (text) return text;
    }
  return '';
};
const attribute = (node: Node | undefined, name: string) => (node && isTag(node) ? (node.attribs[name] ?? '') : '');

/** Words out of a title or a summary, whatever was done to them on the way: tags, entities, entities of entities. */
export const plain = (html: string) => {
  const bare = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(
      /<\/?(?:a|abbr|b|blockquote|br|cite|code|div|em|figcaption|figure|h\d|hr|i|iframe|img|li|mark|ol|p|picture|pre|small|source|span|strong|sub|sup|table|tbody|td|th|thead|tr|u|ul|video)\b[^>]*>/gi,
      (tag) => (/^<\/?(?:a|abbr|b|cite|code|em|i|mark|small|span|strong|sub|sup|u)\b/i.test(tag) ? '' : ' '),
    );
  const once = decodeHTML(bare);
  return (/&(?:#\d+|#x[\da-f]+|[a-z]{2,8});/i.test(once) ? decodeHTML(once) : once).replace(/\s+/g, ' ').trim();
};
const short = (text: string) => {
  if (text.length <= EXCERPT_MAX) return text;
  const cut = text.slice(0, EXCERPT_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), EXCERPT_MAX - 40)).replace(/[\s,;:.–-]+$/, '')}…`;
};

const ZONES: Record<string, string> = {
  CET: '+0100',
  CEST: '+0200',
  BST: '+0100',
  EET: '+0200',
  EEST: '+0300',
  IST: '+0530',
  JST: '+0900',
  AEST: '+1000',
  AEDT: '+1100',
  Z: 'GMT',
  UT: 'GMT',
};
/** Dates as feeds write them. Nothing is ever from tomorrow: a clock that runs ahead would sit on top of the list for good. */
export const dateOf = (text: string, now = Date.now()) => {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return null;
  const tries = [
    clean,
    clean.replace(/\b([A-Z]{1,4})$/, (zone) => ZONES[zone] ?? zone),
    clean.replace(/^[^\d]*,\s*/, ''),
    clean.replace(/ [A-Z]{2,5}$/, ' GMT'),
    clean.replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d(?::\d\d)?).*$/, '$1T$2Z'),
    clean.replace(/(\d)(?:st|nd|rd|th)\b/, '$1'),
  ];
  for (const each of tries) {
    const time = Date.parse(each);
    if (!Number.isNaN(time) && time > 0) return new Date(Math.min(time, now)).toISOString();
  }
  return null;
};

const absolute = (href: string, base: string) => {
  const url = href ? URL.parse(href.trim(), base) : null;
  return url && /^https?:$/.test(url.protocol) ? url.href : '';
};
const linkOf = (node: Node) => {
  const links = childrenOf(node, 'link', 'atom:link');
  const rel = (link: Node) => attribute(link, 'rel') || 'alternate';
  const own = links.find((link) => !attribute(link, 'href') && DomUtils.textContent(link).trim());
  if (own) return DomUtils.textContent(own).trim();
  const alternate = links.filter((link) => rel(link) === 'alternate');
  return attribute(alternate.find((link) => /html/.test(attribute(link, 'type'))) ?? alternate[0] ?? links[0], 'href');
};
const imageOf = (item: Node, html: string, base: string) => {
  const media = [
    ...childrenOf(item, 'media:thumbnail', 'media:content', 'enclosure'),
    ...childrenOf(item, 'media:group').flatMap((group) => childrenOf(group, 'media:thumbnail', 'media:content')),
  ];
  const isImage = (node: Node) =>
    (isTag(node) && local(node.name) === 'media:thumbnail') ||
    /^image/.test(attribute(node, 'type') || attribute(node, 'medium')) ||
    /\.(?:jpe?g|png|webp|avif)(?:\?|$)/i.test(attribute(node, 'url'));
  const given = media.find(isImage);
  if (given) return absolute(attribute(given, 'url'), base);
  // The first real picture in the article; a pixel is there to count readers.
  const [, tag = ''] =
    [...html.matchAll(/(<img\b[^>]*>)/gi)].find(
      ([image]) => !/(?:width|height)=["']?[01]["'\s>]|feedburner|\/pixel|stats?\./i.test(image),
    ) ?? [];
  return absolute(decodeHTML(/\bsrc=["']([^"']+)["']/i.exec(tag)?.[1] ?? ''), base);
};
/** Atom may carry its article as live markup instead of text. */
const htmlIn = (item: Node, ...names: string[]) => {
  for (const name of names)
    for (const child of childrenOf(item, name)) {
      const isMarkup = attribute(child, 'type') === 'xhtml';
      const html = (isMarkup ? DomUtils.getInnerHTML(child) : DomUtils.textContent(child)).trim();
      if (html) return attribute(child, 'type') === 'text' ? '' : html;
    }
  return '';
};

/** RSS 0.9 to 2.0, RSS 1.0 (RDF) and Atom, and what people write that is nearly one of them. */
export const parseFeed = (xml: string, base: string): Feed | null => {
  const document = parseDocument(xml, { xmlMode: true });
  const root = document.children.find((node) => isTag(node) && ['rss', 'rdf:rdf', 'feed', 'channel'].includes(local(node.name)));
  if (!root || !isTag(root)) return null;
  const channel = childrenOf(root, 'channel')[0] ?? root;
  const site = absolute(linkOf(channel), base) || new URL(base).origin;
  // RDF keeps its items beside the channel, not in it.
  const nodes = [...childrenOf(channel, 'item', 'entry'), ...(channel === root ? [] : childrenOf(root, 'item'))];
  let room = HTML_TOTAL;
  const keys = new Set<string>();
  const items = nodes.slice(0, ITEMS_MAX * 2).flatMap((node): FeedItem[] => {
    const full = htmlIn(node, 'content:encoded', 'content');
    const summary = htmlIn(node, 'description', 'summary', 'media:description') || textIn(node, 'description', 'summary');
    const body = full || summary;
    const guid = textIn(node, 'guid', 'id');
    const url = absolute(linkOf(node) || (/^https?:/.test(guid) ? guid : ''), site);
    const words = plain(summary || full);
    const title = plain(textIn(node, 'title')).slice(0, 300) || short(words).slice(0, 90);
    const key = (guid || url || title).slice(0, 500);
    if (!title || keys.has(key)) return [];
    keys.add(key);
    // Something to read here only if there is more of it than the excerpt shows.
    const isArticle = body.length <= HTML_MAX && body.length <= room && plain(body).length > EXCERPT_MAX * 1.5;
    if (isArticle) room -= body.length;
    const author = childrenOf(node, 'author')[0];
    return [
      {
        key,
        url,
        title,
        excerpt: words === title ? '' : short(words),
        html: isArticle ? body : '',
        author: plain(textIn(node, 'dc:creator') || (author && (textIn(author, 'name') || DomUtils.textContent(author))) || '')
          .replace(/^\S+@\S+ \((.+)\)$/, '$1')
          .slice(0, 120),
        date: dateOf(textIn(node, 'pubdate', 'published', 'dc:date', 'updated', 'date')),
        image: imageOf(node, body, url || site),
      },
    ];
  });
  return {
    title: plain(textIn(channel, 'title')).slice(0, 120) || new URL(site).hostname.replace(/^www\./, ''),
    description: plain(textIn(channel, 'description', 'subtitle', 'tagline')).slice(0, 300),
    site,
    items: items.slice(0, ITEMS_MAX),
  };
};

/** The feeds a page says it has, for somebody who gives the address of the site and not of its feed. */
export const feedsIn = (html: string, base: string) =>
  DomUtils.findAll(
    (node) => local(node.name) === 'link' && /\balternate\b/i.test(node.attribs.rel ?? '') && FEED_TYPES.test(node.attribs.type ?? ''),
    parseDocument(html).children,
  )
    .map((node) => absolute(node.attribs.href ?? '', base))
    // The comments have a feed too, and nobody means that one.
    .filter((href) => href && !/comments?\/?(?:feed)?/i.test(new URL(href).pathname));

const reasonOf = (error: unknown): Reason => {
  if (error instanceof FeedError) return error.reason;
  if (error instanceof Error && 'cause' in error && error.cause instanceof FeedError) return error.cause.reason;
  if (error instanceof Error && /Abort|Timeout/.test(error.name)) return 'slow';
  if (error instanceof RangeError) return 'tooBig';
  return 'unreachable';
};

const answer = async (text: string): Promise<Answer> => {
  const url = addressOf(text);
  if (!url) return { state: 'error', reason: 'address' };
  try {
    const page = await read(url);
    const feed = parseFeed(page.body, url.href);
    if (feed) return { state: 'ok', url: page.url, feed };
    const [other] = feedsIn(page.body, url.href);
    const next = other && other !== url.href ? addressOf(other) : null;
    if (!next) return { state: 'error', reason: 'notFeed' };
    const found = await read(next);
    const second = parseFeed(found.body, next.href);
    return second ? { state: 'ok', url: found.url, feed: second } : { state: 'error', reason: 'notFeed' };
  } catch (error) {
    return { state: 'error', reason: reasonOf(error) };
  }
};

export const GET = async (request: Request) => {
  const text = new URL(request.url, 'https://frontpage.local').searchParams.get('url') ?? '';
  const result = await answer(text.slice(0, 2000));
  return Response.json(result, {
    headers: {
      // Kept at the edge for five minutes, and handed out for ten more while a new one is fetched.
      'cache-control':
        result.state === 'ok' ? 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' : 'public, max-age=0, s-maxage=60',
    },
  });
};
