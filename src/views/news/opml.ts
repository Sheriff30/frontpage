import { DomUtils, parseDocument } from 'htmlparser2';

import type { Category, Follow, OpmlFeed } from '@app-types';

export type OpmlFile = { feeds: OpmlFeed[]; repeats: number };
type Element = ReturnType<typeof DomUtils.findAll>[number];

const attribute = (element: Element, ...names: string[]) => {
  for (const [name, value] of Object.entries(element.attribs)) if (names.includes(name.toLowerCase()) && value.trim()) return value.trim();
  return '';
};

/** The list of feeds another reader gave out. Folders in folders become the outermost one. Null when it isn't such a list. */
export const readOpml = (text: string): OpmlFile | null => {
  const document = parseDocument(text, { xmlMode: true });
  const [root] = DomUtils.findAll((element) => element.name.toLowerCase() === 'opml', document.children);
  if (!root) return null;
  const seen = new Set<string>();
  const file: OpmlFile = { feeds: [], repeats: 0 };
  const walk = (element: Element, folder: string) => {
    for (const child of element.children) {
      if (!DomUtils.isTag(child) || child.name.toLowerCase() !== 'outline') continue;
      const url = attribute(child, 'xmlurl', 'url')
        .replace(/^feed:(?:\/\/)?(?=https?:)/i, '')
        .replace(/^feed:/i, 'https:');
      const name = attribute(child, 'title', 'text');
      if (!/^https?:\/\//i.test(url)) {
        walk(child, folder || name);
        continue;
      }
      const key = url
        .toLowerCase()
        .replace(/^https?:/, '')
        .replace(/\/$/, '');
      if (seen.has(key)) file.repeats++;
      else {
        seen.add(key);
        file.feeds.push({
          url,
          title: name.slice(0, 120),
          site: attribute(child, 'htmlurl'),
          category: (folder || attribute(child, 'category').split(/[,/]/).find(Boolean) || '').trim().slice(0, 40),
        });
      }
      walk(child, folder);
    }
  };
  for (const body of DomUtils.findAll((element) => element.name.toLowerCase() === 'body', root.children)) walk(body, '');
  return file;
};

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
export const writeOpml = (follows: Pick<Follow, 'title' | 'url' | 'site' | 'category'>[], categories: Pick<Category, 'id' | 'name'>[]) => {
  const line = ({ title, url, site }: (typeof follows)[number]) =>
    `<outline type="rss" text="${escape(title)}" title="${escape(title)}" xmlUrl="${escape(url)}"${site ? ` htmlUrl="${escape(site)}"` : ''}/>`;
  const folders = categories.map(({ id, name }) => {
    const own = follows.filter(({ category }) => category === id);
    return own.length
      ? [`    <outline text="${escape(name)}" title="${escape(name)}">`, ...own.map((follow) => `      ${line(follow)}`), '    </outline>']
      : [];
  });
  const loose = follows.filter(({ category }) => !categories.some(({ id }) => id === category)).map((follow) => `    ${line(follow)}`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head><title>Frontpage</title></head>',
    '  <body>',
    ...folders.flat(),
    ...loose,
    '  </body>',
    '</opml>',
    '',
  ].join('\n');
};
