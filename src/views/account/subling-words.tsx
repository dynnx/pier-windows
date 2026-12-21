import { useCloudState } from "@/lib/cloud/use-github-account";
import { useT } from "@/lib/i18n";
import { useProfiles } from "@/lib/profiles";
import {
  joinSubling,
  leaveApart,
  leaveSubling,
  sublingLine,
  usePierWithSubling,
  useSublingAccount,
} from "@/lib/subling/account";
import { sublingOwner } from "@/lib/subling/owner";
import { ROW_ACTION, ROW_DESC } from "@/views/settings/kit";
import { ToggleRow } from "@/views/settings/shared";

/** Subling's words under the Pier account: on or off, for the profile they belong to. */
export function SublingWords() {
  const t = useT();
  const account = useSublingAccount();
  const { profiles } = useProfiles();
  if (!account.here) return null;
  const owner = profiles.find((profile) => profile.id === sublingOwner())?.name ?? "";
  return (
    <ToggleRow
      label={t("Subling words")}
      sub={sublingLine(account, t)}
      value={account.working || account.login !== null}
      onChange={(on) => {
        if (!account.working) void (on ? joinSubling() : leaveSubling());
      }}
      lockReason={
        account.mine
          ? undefined
          : t("This account goes with {name}'s words. Sign in for yours in Subling's settings.", {
              name: owner,
            })
      }
    />
  );
}

/** Pier and Subling are signed in to two accounts. Nothing changes until someone picks. */
export function TwoAccounts({ pier }: { pier: string }) {
  const t = useT();
  const account = useSublingAccount();
  const { working } = useCloudState();
  if (!account.ask || !account.login) return null;
  const busy = account.working || working;
  return (
    <div role="group" aria-labelledby="two-accounts" className="flex flex-col items-start gap-3">
      <p id="two-accounts" className="text-[16px] font-semibold text-ink">
        {t("Which account do you want to keep?")}
      </p>
      <p className={`max-w-[62ch] ${ROW_DESC}`}>
        {t(
          "Pier uses {pier} and Subling uses {subling}. The words on this device come along to the one you keep, and nothing is deleted on GitHub.",
          { pier, subling: account.login },
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={ROW_ACTION}
          disabled={busy}
          onClick={() => void joinSubling()}
        >
          {t("Use {name} for both", { name: pier })}
        </button>
        <button
          type="button"
          className={ROW_ACTION}
          disabled={busy}
          onClick={() => void usePierWithSubling()}
        >
          {t("Use {name} for both", { name: account.login })}
        </button>
        <button type="button" className={ROW_ACTION} disabled={busy} onClick={leaveApart}>
          {t("Keep them separate")}
        </button>
      </div>
    </div>
  );
}
