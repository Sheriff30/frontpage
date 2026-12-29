import DOMPurify, { type Config } from 'dompurify';

const CONFIG: Config = {
  ALLOWED_TAGS: [
    'a',
    'abbr',
    'b',
    'blockquote',
    'br',
    'caption',
    'cite',
    'code',
    'dd',
    'del',
    'details',
    'div',
    'dl',
    'dt',
    'em',
    'figcaption',
    'figure',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'i',
    'iframe',
    'img',
    'ins',
    'kbd',
    'li',
    'mark',
    'ol',
    'p',
    'picture',
    'pre',
    's',
    'samp',
    'section',
    'small',
    'span',
    'strong',
    'sub',
    'summary',
    'sup',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'time',
    'tr',
    'u',
    'ul',
    'var',
    'video',
    'audio',
    'source',
  ],
  ALLOWED_ATTR: [
    'href',
    'src',
    'alt',
    'title',
    'width',
    'height',
    'colspan',
    'rowspan',
    'scope',
    'start',
    'reversed',
    'datetime',
    'dir',
    'lang',
    'controls',
    'open',
    'type',
  ],
  ALLOW_DATA_ATTR: false,
  RETURN_DOM_FRAGMENT: true,
};
/** Not the article: buttons to share it, readers counted, other articles. */
const CHROME = /(?:share|sharing|social|related|newsletter|subscribe|promo|advert|sponsor|feedflare|jp-relatedposts|sharedaddy)/i;
const PIXEL = /feedburner|\/pixel|doubleclick|medium\.com\/_\/stat|stats\.wordpress|\/open\.gif/i;

const absolute = (href: string | null, base: string) => {
  const url = href ? URL.parse(href, base || undefined) : null;
  return url && /^(?:https?|mailto):$/.test(url.protocol) ? url.href : '';
};

/** A stranger's HTML, made into an article: nothing that runs, nothing that counts, and every address made whole. */
export const cleanArticle = (html: string, base: string): string => {
  const page = new DOMParser().parseFromString(html, 'text/html');
  for (const element of page.body.querySelectorAll('[class], [id], nav, form, footer, aside'))
    if (element.matches('nav, form, footer, aside') || CHROME.test(`${element.getAttribute('class') ?? ''} ${element.id}`)) {
      // A whole article inside something called "sponsored-content" is still the article.
      if ((element.textContent?.length ?? 0) < 600) element.remove();
    }
  const article = DOMPurify.sanitize(page.body.innerHTML, CONFIG) as unknown as DocumentFragment;
  const holder = document.createElement('div');
  holder.append(article);
  for (const link of holder.querySelectorAll('a')) {
    const href = absolute(link.getAttribute('href'), base);
    if (!href) {
      link.replaceWith(...link.childNodes);
      continue;
    }
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  for (const image of holder.querySelectorAll('img')) {
    const src = absolute(image.getAttribute('src'), base);
    const isPixel = ['width', 'height'].some((side) => /^[01]$/.test(image.getAttribute(side) ?? ''));
    if (!src || isPixel || PIXEL.test(src)) {
      image.remove();
      continue;
    }
    image.src = src;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.alt ||= '';
  }
  // A film becomes the way to it: nothing of somebody else's runs inside the reader.
  for (const frame of holder.querySelectorAll('iframe')) {
    const src = absolute(frame.getAttribute('src'), base);
    const link = document.createElement('a');
    link.href = src.replace(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+).*/, 'youtube.com/watch?v=$1');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'embed';
    link.textContent = URL.parse(link.href)?.hostname.replace(/^www\./, '') ?? '';
    if (src) frame.replaceWith(link);
    else frame.remove();
  }
  for (const media of holder.querySelectorAll('video, audio')) media.setAttribute('controls', '');
  for (const media of holder.querySelectorAll('source, video, audio')) {
    const src = media.getAttribute('src');
    if (src) media.setAttribute('src', absolute(src, base));
  }
  // The page has a title already.
  for (const heading of holder.querySelectorAll('h1')) {
    const lower = document.createElement('h2');
    lower.append(...heading.childNodes);
    heading.replaceWith(lower);
  }
  for (const table of holder.querySelectorAll('table, pre')) table.setAttribute('tabindex', '0');
  return holder.innerHTML;
};
