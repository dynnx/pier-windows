import { AvatarImage } from "@/components/avatar-image";
import { useCloudState } from "@/lib/cloud/use-github-account";
import { useT } from "@/lib/i18n";
import { isNuvioProviderActive } from "@/lib/nuvio/nuvio-client";
import { isPlaceholderName, type Profile } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import type { User } from "@/lib/stremio";

export function ProfileAvatar({
  profile,
  user,
  fallbackAvatar,
  size = "md",
}: {
  profile: Profile | null;
  user: User | null;
  fallbackAvatar: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dim = size === "lg" ? "h-12 w-12" : size === "sm" ? "h-7 w-7" : "h-9 w-9";
  const src = profile?.avatar ?? fallbackAvatar ?? user?.avatar ?? null;
  const ringStyle = profile?.color ? { boxShadow: `0 0 0 2px ${profile.color}` } : undefined;

  if (!src && profile?.name && profile?.color) {
    const textDim =
      size === "lg"
        ? "text-base font-bold"
        : size === "sm"
          ? "text-[10px] font-bold"
          : "text-xs font-semibold";
    return (
      <div
        className={`${dim} shrink-0 overflow-hidden rounded-full flex items-center justify-center text-white shadow-sm ring-1 ring-edge`}
        style={{ backgroundColor: profile.color, ...ringStyle }}
      >
        <span className={textDim}>{(profile.name.slice(0, 2) || "P").toUpperCase()}</span>
      </div>
    );
  }

  return (
    <div className={`${dim} shrink-0 overflow-hidden rounded-full bg-elevated`} style={ringStyle}>
      <AvatarImage src={src} className="h-full w-full object-cover" />
    </div>
  );
}

export function SubtitleText() {
  const t = useT();
  const { user } = useCloudState();
  return <>{user ? t("Synced as {name}", { name: user.login }) : t("Not synced")}</>;
}

/**
 * Whose profile is on: the name and picture the profile row shows, and the profile menu's header
 * with it. A Nuvio account has its own pictures, so the Stremio account's are left out there.
 */
export function useAccountIdentity(user: User | null, activeProfile: Profile | null) {
  const t = useT();
  const { settings } = useSettings();
  const isNuvio =
    settings.accountProvider === "nuvio" ||
    (typeof isNuvioProviderActive === "function" ? isNuvioProviderActive() : false);
  const harborAvatar = settings.harborAvatar?.startsWith("/kids/avatars/")
    ? null
    : settings.harborAvatar;
  const isPlaceholder =
    typeof isPlaceholderName === "function" ? isPlaceholderName(activeProfile?.name) : false;
  const fromAccount = user?.fullname ?? user?.email?.split("@")[0];
  const name = isNuvio
    ? activeProfile?.name || t("profile.fallback")
    : isPlaceholder
      ? (fromAccount ?? activeProfile?.name ?? t("profile.fallback"))
      : (activeProfile?.name ?? fromAccount ?? t("profile.fallback"));
  return {
    name,
    isNuvio,
    avatarUser: isNuvio ? null : user,
    fallbackAvatar: isNuvio ? null : harborAvatar,
  };
}
