const controllers = new Map<string, AbortController>();

export function fullDownloadEnabled(): boolean {
  try {
    const raw = localStorage.getItem("harbor.settings");
    if (!raw) return false;
    return (JSON.parse(raw) as { torrentFullDownload?: boolean }).torrentFullDownload === true;
  } catch {
    return false;
  }
}

export function startFullDownload(infoHash: string, url: string): void {
  // On Pier Server the server fetches the rest itself (server-engine.ts asks for it).
  if (controllers.has(infoHash) || url.startsWith("torrent:")) return;
  const ctrl = new AbortController();
  controllers.set(infoHash, ctrl);
  void (async () => {
    try {
      const res = await fetch(url, { signal: ctrl.signal, headers: { Range: "bytes=0-" } });
      const reader = res.body?.getReader();
      if (!reader) return;
      for (;;) {
        const { done } = await reader.read();
        if (done) break;
      }
    } catch {
      /* aborted, stream ended, or network error - safe to drop */
    } finally {
      controllers.delete(infoHash);
    }
  })();
}

export function stopFullDownload(infoHash: string): void {
  const c = controllers.get(infoHash);
  if (c) {
    c.abort();
    controllers.delete(infoHash);
  }
}

export function stopAllFullDownloads(): void {
  for (const c of controllers.values()) c.abort();
  controllers.clear();
}
