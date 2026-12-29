/** Reading and writing OPML brings an XML parser along: only for those who ask. */
export const loadWriter = async () => (await import('./opml')).writeOpml;
