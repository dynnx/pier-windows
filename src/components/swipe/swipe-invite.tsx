import { useEffect, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import QRCode from "qrcode";
import { useT } from "@/lib/i18n";
import { remoteUiUrl } from "@/lib/remote/protocol";
import { useWebRemoteKey } from "@/lib/remote/use-web-remote-key";
import { SWIPE_TITLE } from "./swipe-cards";
import { QR_DARK, QR_LIGHT } from "@/lib/tv-handoff/handoff-qr";

/** The code that opens Pier's phone page. Goes away by itself once a phone has the titles. */
export function SwipeInvite({ children }: { children: ReactNode }) {
  const t = useT();
  const key = useWebRemoteKey();
  const [ip, setIp] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState<string | null>(null);
  const url = ip && key ? remoteUiUrl(ip, key) : null;

  useEffect(() => {
    let alive = true;
    void invoke<string | null>("lan_ip")
      .catch(() => null)
      .then((found) => alive && setIp(found));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    void QRCode.toDataURL(url, {
      margin: 1,
      width: 520,
      errorCorrectionLevel: "M",
      color: { dark: QR_DARK, light: QR_LIGHT },
    })
      .then((png) => alive && setCode(png))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [url]);

  const failed = ip === null || key === null;
  return (
    <div className="my-auto flex flex-col items-center gap-6 text-center">
      <h2 className={`${SWIPE_TITLE} text-[32px]`}>
        {failed ? t("The phone remote could not start") : t("Scan this with the other phone")}
      </h2>
      {!failed && (
        <div className="h-60 w-60 overflow-hidden rounded-[6px] bg-white p-2.5">
          {code && <img src={code} alt={t("QR code")} className="h-full w-full" />}
        </div>
      )}
      {children}
    </div>
  );
}
