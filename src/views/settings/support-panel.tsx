import { ArrowUpRight, Heart } from "./icons";
import type { ReactNode, SyntheticEvent } from "react";
import amfIcon from "@/assets/support/amf.png";
import charityNavigatorIcon from "@/assets/support/charity-navigator.png";
import effIcon from "@/assets/support/eff.png";
import internetArchiveIcon from "@/assets/support/internet-archive.png";
import msfIcon from "@/assets/support/msf.png";
import nationalPcfIcon from "@/assets/support/nationalpcf.png";
import stJudeIcon from "@/assets/support/stjude.png";
import { useT } from "@/lib/i18n";
import { PIER_SPONSOR_SHORT, PIER_SPONSOR_URL } from "@/lib/support-pier";
import { openUrl } from "@/lib/window";
import { badgeIconUrl } from "@/views/profile/badge-catalog";
import { SettingRow } from "./kit";
import { ROW_DESC, Section } from "./shared";
import { SButton, SRow } from "./ui";

const CHARITY_NAVIGATOR = "https://www.charitynavigator.org/";

const CHARITIES = [
  {
    name: "St. Jude Children's Research Hospital",
    url: "https://www.stjude.org",
    icon: stJudeIcon,
    blurb:
      "Childhood cancer research and treatment. Families are never billed for care, travel, housing, or food.",
  },
  {
    name: "National Pediatric Cancer Foundation",
    url: "https://nationalpcf.org",
    icon: nationalPcfIcon,
    blurb: "Funds research into less toxic, more targeted treatments for childhood cancer.",
  },
  {
    name: "Electronic Frontier Foundation",
    url: "https://www.eff.org",
    icon: effIcon,
    blurb:
      "Defends privacy, free expression, and the open internet, in the courts and in the code.",
  },
  {
    name: "Internet Archive",
    url: "https://archive.org/donate",
    icon: internetArchiveIcon,
    blurb: "Keeps the web's memory alive. Pier would be poorer without it.",
  },
  {
    name: "Doctors Without Borders",
    url: "https://www.doctorswithoutborders.org/",
    icon: msfIcon,
    blurb: "Emergency medical care in crisis zones, independent of politics.",
  },
  {
    name: "Against Malaria Foundation",
    url: "https://www.againstmalaria.com/",
    icon: amfIcon,
    blurb: "Insecticide-treated nets. One of the most cost-effective interventions measured.",
  },
];

const LEAD_IMG = "h-[22px] w-[22px] shrink-0 object-contain";
const CHARITY_IMG = "h-9 w-9 shrink-0 rounded-[9px] object-cover";

function OutArrow() {
  return (
    <ArrowUpRight
      size={18}
      strokeWidth={2.2}
      className="shrink-0 text-ink-subtle rtl:-scale-x-100"
    />
  );
}

function OpenButton({ label, url, primary }: { label: string; url: string; primary?: boolean }) {
  return (
    <SButton variant={primary ? "primary" : "secondary"} onClick={() => openUrl(url)}>
      {label}
      <ArrowUpRight size={17} strokeWidth={2.2} className="shrink-0 rtl:-scale-x-100" />
    </SButton>
  );
}

function Prose({ children }: { children: ReactNode }) {
  return <p className={`max-w-[70ch] ${ROW_DESC}`}>{children}</p>;
}

/** A picture that cannot load leaves no broken frame behind. */
function hideBroken(e: SyntheticEvent<HTMLImageElement>) {
  e.currentTarget.style.visibility = "hidden";
}

export function SupportPanel() {
  const t = useT();
  return (
    <>
      <Section
        title={t("Support Pier")}
        subtitle={t(
          "Pier is free and made by one person. If you enjoy it, you can support development.",
        )}
      >
        <SettingRow
          icon={<Heart size={20} strokeWidth={2.2} className="shrink-0 text-ink" />}
          label={t("Support Pier")}
          desc={t("Opens {site} in your browser.", { site: PIER_SPONSOR_SHORT })}
        >
          <OpenButton label={t("Donate")} url={PIER_SPONSOR_URL} primary />
        </SettingRow>
      </Section>

      <Section
        title={t("Built on Stremio")}
        subtitle={t(
          "Pier would not be possible without Stremio. It is the foundation everything here is built on.",
        )}
      >
        <Prose>
          {t(
            "Pier speaks Stremio's addon protocol, and the whole ecosystem of addons grows out of their work. Thank you to everyone who builds it.",
          )}
        </Prose>
      </Section>

      <Section
        title={t("Badges for giving")}
        subtitle={t("Give to any charity below, and the badge lands on your profile.")}
      >
        <SRow
          leading={
            <img
              src={badgeIconUrl("donator")}
              alt=""
              draggable={false}
              onError={hideBroken}
              className={LEAD_IMG}
            />
          }
          title={t("Charity")}
          description={t("For donating to a charity.")}
        />
        <SRow
          leading={
            <img
              src={badgeIconUrl("top_donator")}
              alt=""
              draggable={false}
              onError={hideBroken}
              className={LEAD_IMG}
            />
          }
          title={t("Charity $100+")}
          description={t("For giving more than $100 to charity.")}
        />
      </Section>

      <Section
        title={t("If you would rather give it away")}
        subtitle={t(
          "No affiliation, no referral links, and Pier gets nothing from these. They are good places for money to do some good.",
        )}
      >
        {CHARITIES.map((c) => (
          <SRow
            key={c.url}
            leading={
              <img
                src={c.icon}
                alt=""
                draggable={false}
                onError={hideBroken}
                className={CHARITY_IMG}
              />
            }
            leadSize="lg"
            title={c.name}
            description={t(c.blurb)}
            onClick={() => openUrl(c.url)}
            trailing={<OutArrow />}
          />
        ))}
        <SRow
          leading={
            <img
              src={charityNavigatorIcon}
              alt=""
              draggable={false}
              onError={hideBroken}
              className={CHARITY_IMG}
            />
          }
          leadSize="lg"
          title={t("Charity Navigator")}
          description={t("Look any of them up before you give, or find a cause of your own.")}
          onClick={() => openUrl(CHARITY_NAVIGATOR)}
          trailing={<OutArrow />}
        />
      </Section>
    </>
  );
}
