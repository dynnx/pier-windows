// A finished EPUB from Downloads opens in Pier's own reader, like a book in a local folder. It has a
// source of its own that no list shows, and it goes by its download, so only those files open.

export const DOWNLOADED_BOOKS = "local:downloads";

export const downloadedBookRoute = (downloadId: string): string =>
  `source:${encodeURIComponent(DOWNLOADED_BOOKS)}:${encodeURIComponent(downloadId)}`;
