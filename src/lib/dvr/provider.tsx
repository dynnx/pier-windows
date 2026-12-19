import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { keepRecording } from "./finished";
import {
  onServerRecordings,
  readServerRecordings,
  recordsOnServer,
  removeOnServer,
  startOnServer,
  stopOnServer,
  unplanOnServer,
} from "./server";
import type { DvrSession, DvrStartArgs, PlannedRecording } from "./types";

const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type DvrContextValue = {
  sessions: DvrSession[];
  start: (args: DvrStartArgs) => Promise<string>;
  stop: (id: string) => Promise<void>;
  reveal: (path: string) => Promise<void>;
  trash: (path: string) => Promise<void>;
  defaultDir: () => Promise<string>;
  dismiss: (id: string) => void;
  /** What Pier Server starts by itself later. Always empty in the app. */
  planned: PlannedRecording[];
  unplan: (id: string) => Promise<void>;
};

const DvrContext = createContext<DvrContextValue | null>(null);

export function DvrProvider({ children }: { children: ReactNode }) {
  const [sessions, setSessions] = useState<DvrSession[]>([]);
  const [terminal, setTerminal] = useState<DvrSession[]>([]);
  const [planned, setPlanned] = useState<PlannedRecording[]>([]);

  const readServer = useCallback(async () => {
    const now = await readServerRecordings().catch(() => null);
    if (!now) return;
    setSessions(now.sessions.filter((s) => s.state === "recording"));
    setPlanned(now.planned);
  }, []);

  useEffect(() => {
    if (!recordsOnServer()) return;
    void readServer();
    return onServerRecordings((notice) => {
      const session = notice.session as DvrSession | undefined;
      if (notice.event === "progress" && session) {
        setSessions((prev) =>
          prev.some((s) => s.id === session.id)
            ? prev.map((s) => (s.id === session.id ? session : s))
            : [...prev, session],
        );
        return;
      }
      if (session && (notice.event === "done" || notice.event === "error")) {
        setSessions((prev) => prev.filter((s) => s.id !== session.id));
        setTerminal((prev) => [...prev.filter((s) => s.id !== session.id), session]);
      }
      void readServer();
    });
  }, [readServer]);

  useEffect(() => {
    if (!IS_TAURI) return;
    let cancelled = false;
    invoke<DvrSession[]>("dvr_list")
      .then((list) => {
        if (!cancelled) setSessions(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!IS_TAURI) return;
    const unlisteners: UnlistenFn[] = [];
    listen<DvrSession>("dvr://progress", (e) => {
      setSessions((prev) => {
        const idx = prev.findIndex((s) => s.id === e.payload.id);
        if (idx < 0) return [...prev, e.payload];
        const next = prev.slice();
        next[idx] = e.payload;
        return next;
      });
    })
      .then((u) => unlisteners.push(u))
      .catch(() => {});
    listen<DvrSession>("dvr://done", (e) => {
      setSessions((prev) => prev.filter((s) => s.id !== e.payload.id));
      keepRecording(e.payload);
      setTerminal((prev) => [...prev.filter((s) => s.id !== e.payload.id), e.payload]);
    })
      .then((u) => unlisteners.push(u))
      .catch(() => {});
    listen<DvrSession>("dvr://error", (e) => {
      setSessions((prev) => prev.filter((s) => s.id !== e.payload.id));
      keepRecording(e.payload);
      setTerminal((prev) => [...prev.filter((s) => s.id !== e.payload.id), e.payload]);
    })
      .then((u) => unlisteners.push(u))
      .catch(() => {});
    return () => {
      unlisteners.forEach((u) => u());
    };
  }, []);

  const start = useCallback(async (args: DvrStartArgs) => {
    if (recordsOnServer()) {
      const id = await startOnServer(args);
      void readServer();
      return id;
    }
    return invoke<string>("dvr_start", { args });
  }, [readServer]);

  const stop = useCallback(async (id: string) => {
    if (recordsOnServer()) await stopOnServer(id);
    else await invoke("dvr_stop", { id });
  }, []);

  const reveal = useCallback(async (path: string) => {
    await invoke("dvr_reveal", { path });
  }, []);

  const trash = useCallback(async (path: string) => {
    if (recordsOnServer()) await removeOnServer(path);
    else await invoke("dvr_trash", { path });
  }, []);

  const unplan = useCallback(
    async (id: string) => {
      await unplanOnServer(id);
      await readServer();
    },
    [readServer],
  );

  const defaultDir = useCallback(async () => {
    return invoke<string>("dvr_default_dir");
  }, []);

  const dismiss = useCallback((id: string) => {
    setTerminal((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const all = [...sessions, ...terminal];

  return (
    <DvrContext.Provider
      value={{
        sessions: all,
        start,
        stop,
        reveal,
        trash,
        defaultDir,
        dismiss,
        planned,
        unplan,
      }}
    >
      {children}
    </DvrContext.Provider>
  );
}

export function useDvr(): DvrContextValue {
  const v = useContext(DvrContext);
  if (!v) throw new Error("useDvr must be used within DvrProvider");
  return v;
}
