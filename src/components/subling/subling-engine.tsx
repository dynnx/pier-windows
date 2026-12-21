import { useEffect, useState } from "react";
import { followPierAccount } from "@/lib/subling/account";
import { installSublingHost, readSublingLanguages } from "@/lib/subling/host";
import { startSublingEngine, useSublingEngineWanted } from "@/lib/subling/state";
import { useSettings } from "@/lib/settings";

const START_AFTER_MS = 12_000;

/** Subling's background page. Waits until Harbor has settled, or until something asks for it. */
export function SublingEngine() {
  const { settings } = useSettings();
  const wanted = useSublingEngineWanted();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!settings.sublingInPlayer) return;
    void readSublingLanguages().catch(() => {});
    const timer = setTimeout(startSublingEngine, START_AFTER_MS);
    return () => clearTimeout(timer);
  }, [settings.sublingInPlayer]);

  useEffect(() => followPierAccount(settings.sublingInPlayer), [settings.sublingInPlayer]);

  useEffect(() => {
    if (!wanted) return;
    installSublingHost();
    setReady(true);
  }, [wanted]);

  if (!ready) return null;
  return (
    <iframe
      title="Subling"
      src="/subling/ios/engine.html"
      aria-hidden
      tabIndex={-1}
      className="pointer-events-none fixed bottom-0 end-0 h-1 w-1 opacity-0"
    />
  );
}
