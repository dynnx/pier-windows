import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { useBpT } from "../bp-i18n";
import { BpsButton, BpsButtonRow, BpsPageHeader } from "../studio";

/** A page of Settings that changes Home or the menu, with the way back on top. */
export function BpHomePane({
  title,
  subtitle,
  actions,
  onBack,
  children,
}: {
  title: string;
  subtitle?: string;
  /** BpsButton, beside the way back. */
  actions?: ReactNode;
  onBack: () => void;
  children: ReactNode;
}) {
  const t = useBpT();
  return (
    <div className="flex min-h-full flex-col gap-[clamp(14px,2.4vh,28px)]">
      <BpsButtonRow wrap>
        <BpsButton
          icon={<ChevronLeft aria-hidden size={18} strokeWidth={2} className="dir-icon" />}
          onSelect={onBack}
        >
          {t("Settings")}
        </BpsButton>
        {actions}
      </BpsButtonRow>
      <BpsPageHeader title={title} subtitle={subtitle} />
      {children}
    </div>
  );
}

/** Dialogs belong to the whole screen: inside the page they would scroll away with it. */
export function BpOver({ children }: { children: ReactNode }) {
  const root = document.querySelector("[data-bp-root]");
  return root ? createPortal(children, root) : <>{children}</>;
}
