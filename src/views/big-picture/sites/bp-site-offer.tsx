import type { SiteOffer } from "@/lib/video-sites/install";
import { useBpT } from "../bp-i18n";
import { BpChip, BpChipRow } from "../bp-library-chips";
import { BpRoom, BpTextRow } from "../extensions/bp-room";

function hostText(t: ReturnType<typeof useBpT>, rule: string): string {
  if (rule.toLowerCase() === "everywhere") return t("Any address on the internet");
  if (rule.startsWith(".")) return t("{host} and everything under it", { host: rule.slice(1) });
  return rule;
}

/** Everything a video site asks for, before it is added. */
export function BpOfferPage({
  offer,
  returnKey,
  onBack,
  onAccept,
}: {
  offer: SiteOffer;
  returnKey?: string;
  onBack: () => void;
  onAccept: () => void;
}) {
  const t = useBpT();
  const { config, replaces, newAddresses } = offer;
  const addresses = replaces ? newAddresses : config.allowUrls;
  const facts = [
    offer.signature === "valid"
      ? t("The plugin is signed, and the signature fits.")
      : t("The plugin is not signed, so Pier can't tell if someone changed it."),
    offer.runsFetchedCode
      ? t(
          "It can run code it gets from those addresses. That code stays locked in with the plugin.",
        )
      : "",
    t("It can't see your files, your accounts or the rest of Pier."),
    config.usesSignIn
      ? t("Pier can't sign in to video sites, so parts that need an account won't work.")
      : "",
    config.usesCaptcha
      ? t(
          "The site may ask to check that you are a person. Pier can't do that check, so it stops there.",
        )
      : "",
  ].filter(Boolean);
  return (
    <BpRoom
      title={
        replaces
          ? t("Update {name}?", { name: config.name })
          : t("Add {name}?", { name: config.name })
      }
      note={t(
        "Pier did not make it and has not checked it. Only go on if you trust the people behind it.",
      )}
      returnKey={returnKey}
      onBack={onBack}
    >
      <BpTextRow index={0} restoreKey="offer:from" name={t("Comes from")}>
        {`${offer.configUrl}\n${t("Made by")}: ${config.author || t("It does not say")}`}
      </BpTextRow>
      {addressGroups(addresses).map((group, i) => (
        <BpTextRow
          key={i}
          index={1 + i}
          restoreKey={`offer:addresses:${i}`}
          name={
            i > 0
              ? undefined
              : replaces
                ? t("New addresses it may contact")
                : t("Addresses it may contact")
          }
        >
          {group.length ? group.map((rule) => hostText(t, rule)).join("\n") : t("None")}
        </BpTextRow>
      ))}
      <BpTextRow
        index={1 + addressGroups(addresses).length}
        restoreKey="offer:facts"
        name={t("Good to know")}
      >
        {facts.join("\n")}
      </BpTextRow>
      <div data-bp-rail-row={2 + addressGroups(addresses).length}>
        <BpChipRow>
          <BpChip label={t("Cancel")} restoreKey="offer:no" onSelect={onBack} />
          <BpChip
            label={replaces ? t("Update") : t("Add")}
            restoreKey="offer:yes"
            onSelect={onAccept}
          />
        </BpChipRow>
      </div>
    </BpRoom>
  );
}

/** A row taller than the screen can't be read with a remote, so a long list is several rows. */
function addressGroups(addresses: string[]): string[][] {
  if (!addresses.length) return [[]];
  const groups: string[][] = [];
  for (let at = 0; at < addresses.length; at += 12) groups.push(addresses.slice(at, at + 12));
  return groups;
}
