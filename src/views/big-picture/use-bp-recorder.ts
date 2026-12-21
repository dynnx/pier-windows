import { useStorageVolumes } from "@/lib/android-tv/tools";
import { placeOf, recordingsOn } from "@/lib/download/tv-room";
import { useDvr } from "@/lib/dvr/provider";
import { planId, planShow, startArgs, type RecordChoice } from "@/lib/dvr/tv-plan";
import { headersFromChannel } from "@/lib/iptv/channel-headers";
import type { EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { useSettings } from "@/lib/settings";

/** Recording live TV, now or when a show starts. Recordings go where videos are saved. */
export function useBpRecorder() {
  const { settings } = useSettings();
  const volumes = useStorageVolumes();
  const dvr = useDvr();
  const folder = async () =>
    recordingsOn(placeOf(settings.downloadDir, volumes)) ?? (await dvr.defaultDir());

  return {
    ...dvr,
    record: async (
      from: { url: string; channel: string; headers?: Record<string, string> },
      choice: RecordChoice,
    ) => {
      await dvr.start(startArgs(from, choice, await folder(), Date.now()));
    },
    schedule: async (channel: IptvChannel, program: EpgProgram) => {
      const id = planId(channel.id, program.startMs);
      if (dvr.plans.some((plan) => plan.id === id && !plan.missed)) return dvr.unplan(id);
      await dvr.plan(planShow(channel, program, await folder(), headersFromChannel(channel)));
    },
  };
}
