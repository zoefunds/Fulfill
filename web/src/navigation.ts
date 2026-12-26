/** Load a new document so browser history, bookmarks, and page entry points work normally. */
export function loadPage(path: string) {
  window.location.assign(path);
}
