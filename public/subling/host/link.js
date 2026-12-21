/* Pier — joins Subling's GitHub sync with the Pier account (src/lib/subling/account.ts).
 *
 * Runs in Subling's background, after bg/sync.js, which stays as Subling has it. The first sync with
 * an account may only add: Subling reads a word's time without the word as "removed", so before that
 * sync the removals of this device are forgotten, and what is here is dated after any removal on
 * GitHub. After it, sync goes on as always and removals count again.
 */
(function (g) {
  const SL = g.SL;
  const local = () => SL.api.storage.local;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

  /** The words here without removals, each newer than its removal on GitHub. */
  function wordsToAdd(here, there) {
    const out = {};
    for (const [word, [status, ts]] of Object.entries(here)) {
      if (!status) continue;
      const other = own(there, word);
      out[word] = [status, other && !other[0] && other[1] >= ts ? other[1] + 1 : ts];
    }
    return out;
  }

  const bringWords = (remote) =>
    SL.wordsSerial(async () => {
      const all = await local().get(null);
      const words = Object.fromEntries(Object.entries(all).filter(([key]) => /^wt?:/.test(key)));
      const set = {};
      for (const [lang, entries] of Object.entries(SL.sync.wordsFromStorage(words))) {
        const next = SL.sync.wordsToStorage(wordsToAdd(entries, own(remote.words, lang)));
        // Always both: a time without its word reads as a removal.
        set['w:' + lang] = next.w;
        set['wt:' + lang] = next.wt;
      }
      const bookmarks = {};
      for (const [id, mark] of Object.entries(all.bookmarks || {})) {
        if (!mark || mark.deleted) continue;
        const other = own(remote.bookmarks, id);
        const ts = Number(mark.ts) || 0;
        bookmarks[id] = other && other.deleted && other.ts >= ts ? Object.assign({}, mark, { ts: other.ts + 1 }) : mark;
      }
      if (all.bookmarks) set.bookmarks = bookmarks;
      if (Object.keys(set).length) await local().set(set);
    });

  async function bringCards(remote) {
    const here = await SL.cards.forSync();
    const there = remote.deck || {};
    const back = {};
    for (const [id, card] of Object.entries(here)) {
      const other = own(there, id);
      if (!other) continue;
      if (card.deleted && !other.deleted) back[id] = other;
      if (!card.deleted && other.deleted && other.updated >= card.updated) {
        back[id] = Object.assign({}, card, { updated: other.updated + 1 });
      }
    }
    if (Object.keys(back).length) await SL.cards.restore(back);
  }

  /** What GitHub has of this account. Throws when it can't be read, before anything here changes. */
  async function readRemote(token, before) {
    const { findGist, readGist } = SL.sync._gh;
    let gist = before && before.gistId;
    if (gist) {
      try {
        return (await readGist(token, gist)).doc;
      } catch (e) {
        if (e.status !== 404) throw e;
      }
    }
    const found = await findGist(token);
    if (found) return (await readGist(token, found.id)).doc;
    // The sign-in of before still sees the words but this one doesn't: no second file beside them.
    if (gist && before.token !== token) {
      const seen = await readGist(before.token, gist).then((r) => !!r.doc, () => false);
      if (seen) throw new SL.sync.SyncError('This sign-in cannot reach the words on GitHub.');
    }
    return null;
  }

  /** Signs Subling in with a token Pier has. On any failure the sign-in of before stays. */
  async function link({ token }) {
    for (let tries = 0; (await SL.sync.status()).busy && tries < 240; tries++) await wait(250);
    const { login } = await SL.sync._gh.ghUser(token);
    const { syncConfig, syncState } = await local().get(['syncConfig', 'syncState']);
    const before = syncConfig && syncConfig.token && syncConfig.login === login ? syncConfig : null;
    const first = !before || !(syncState && syncState.lastSync);
    const remote = SL.sync.normalize(await readRemote(token, before));
    if (first) {
      await bringWords(remote);
      if (SL.cards) await bringCards(remote);
      await local().set({ syncState: {} });
    }
    try {
      await SL.sync.setConfig({ token });
    } catch (e) {
      // The words are safe; only a card on its way to Anki failed, which Subling tries again.
      if (!String(e && e.message).startsWith('Words synced')) {
        if (syncConfig) await local().set({ syncConfig });
        else await local().remove('syncConfig');
        await local().set({ syncState: syncState || {} });
        throw e;
      }
    }
    return { login };
  }

  SL.sync.link = link;
})(typeof globalThis !== 'undefined' ? globalThis : self);
