import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { PIER_SPONSOR_SHORT, PIER_SPONSOR_URL } from "@/lib/support-pier";
import { QR_DARK, QR_LIGHT } from "@/lib/tv-handoff/handoff-qr";
import { useBpT } from "./bp-i18n";
import { SL_TEXT, SlButtons, SlPage } from "./subling/bp-subling-parts";

/** Settings > Interface > Support Pier: the sponsor page as a code for the phone, and its address. */
export function BpSupport({ onBack }: { onBack: () => void }) {
  const t = useBpT();
  const [qr, setQr] = useState("");
  useEffect(() => {
    let live = true;
    void QRCode.toDataURL(PIER_SPONSOR_URL, {
      margin: 1,
      width: 420,
      errorCorrectionLevel: "M",
      color: { dark: QR_DARK, light: QR_LIGHT },
    })
      .then((png) => live && setQr(png))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  return (
    <SlPage title={t("Support Pier")} back={t("Interface")} onBack={onBack} ready>
      <div className="flex items-center gap-[clamp(24px,3vw,56px)]">
        {qr && (
          <span className="shrink-0 rounded-[12px] bg-white p-[10px]">
            <img src={qr} alt="" className="h-[clamp(180px,32vh,360px)] w-auto" />
          </span>
        )}
        <div className="flex flex-col gap-[1.6vh]">
          <p className={SL_TEXT}>
            {t("Pier is free and made by one person. If you enjoy it, you can support development.")}
          </p>
          <p className="font-mono text-[clamp(22px,4vh,44px)] font-semibold text-ink">
            {PIER_SPONSOR_SHORT}
          </p>
        </div>
      </div>
      <SlButtons list={[{ label: t("Done"), main: true, onPress: onBack }]} />
    </SlPage>
  );
}
