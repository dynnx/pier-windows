import { usePlanned } from "@/lib/dvr/planned";

/** The mark on a show that will be recorded. */
export function BpPlannedDot({ id }: { id: string }) {
  return usePlanned(id) ? (
    <span aria-hidden className="size-[9px] shrink-0 rounded-full bg-[#e5484d]" />
  ) : null;
}
