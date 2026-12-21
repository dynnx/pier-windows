import { createPortal } from "react-dom";
import { planId, recordProblem } from "@/lib/dvr/tv-plan";
import { usePlanned } from "@/lib/dvr/planned";
import type { EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { formatTimeLabel } from "@/views/live/guide/guide-utils";
import { useBpT } from "./bp-i18n";
import { BpPick, bpRootElement } from "./extensions/bp-room";
import { useBpRecorder } from "./use-bp-recorder";

export type LaterShow = { channel: IptvChannel; program: EpgProgram };

/** A show that has not started: record it when it does, or watch the channel now. */
export function BpGuideRecord({
  show,
  onWatch,
  onProblem,
  onClose,
}: {
  show: LaterShow;
  onWatch: () => void;
  onProblem: (text: string | null) => void;
  onClose: () => void;
}) {
  const t = useBpT();
  const recorder = useBpRecorder();
  const { channel, program } = show;
  const planned = usePlanned(planId(channel.id, program.startMs));
  const root = bpRootElement();
  if (!root) return null;
  const times = `${formatTimeLabel(program.startMs)} – ${formatTimeLabel(program.endMs)}`;
  return createPortal(
    <BpPick
      title={`${program.title || channel.name} · ${times}`}
      options={[
        { value: "record", label: planned ? t("Cancel recording") : t("Record") },
        { value: "watch", label: t("Watch now") },
      ]}
      value=""
      onPick={(value) => {
        if (value === "watch") return onWatch();
        recorder.schedule(channel, program).then(
          () => onProblem(null),
          (error: unknown) =>
            onProblem(t(recordProblem(error instanceof Error ? error.message : String(error)))),
        );
      }}
      onClose={onClose}
    />,
    root,
  );
}
