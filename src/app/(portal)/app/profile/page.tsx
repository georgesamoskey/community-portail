"use client";

/** `ProfileSummary` (app Android). */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLogout } from "@/lib/offline/use-logout";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { inviteRouteFromText } from "@/lib/deep-links";
import { pushToast } from "@/components/native-ux";
import { MemberAvatar } from "@/components/member-avatar";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { QrScanner, ThemeSwitcher } from "@/components/native-plus";
import { Icon, MenuRow, SettingsSection } from "@/components/mobile/settings";

type Me = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
  avatar?: string | null;
  profile?: { avatar?: string | null };
};

const CLIP_WATCH = "akiba-clip-watch";

export default function ProfileHubPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { data: session } = useSession();
  const { logout, busy } = useLogout();
  const me = useBff<Me>("/users/me");
  const engagement = useBff<{ currentStreak?: number; streakAtRisk?: boolean }>(
    "/engagement/me",
  );
  const [clipWatch, setClipWatch] = useState(true);
  const [canScan, setCanScan] = useState(false);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    setClipWatch(localStorage.getItem(CLIP_WATCH) !== "0");
    setCanScan("BarcodeDetector" in window);
  }, []);

  const name =
    `${me.data?.firstName ?? ""} ${me.data?.lastName ?? ""}`.trim() ||
    session?.user?.name ||
    t("m.profile_default_user_name");
  const phone = me.data?.phone ?? me.data?.phoneNumber ?? "";
  const streak = engagement.data?.currentStreak ?? 0;

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <section className="mobile-trust-gradient -mx-4 -mt-6 rounded-b-3xl px-5 py-6 text-center text-white sm:-mx-6 md:mx-0 md:mt-0 md:rounded-3xl">
        <div className="mx-auto flex w-fit rounded-full ring-4 ring-white/30">
          <MemberAvatar
            name={name}
            avatarUrl={me.data?.avatar ?? me.data?.profile?.avatar}
            size="lg"
            className="!h-24 !w-24 !text-2xl"
          />
        </div>
        <h1 className="mt-3 text-xl font-bold">{name}</h1>
        {phone ? <p className="mt-1 text-sm text-white/85">{phone}</p> : null}
        {streak > 0 ? (
          <p className="mt-2 inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            {t("m.home_summary_streak", { a: streak })}
          </p>
        ) : null}
      </section>

      {engagement.data?.streakAtRisk ? (
        <button
          type="button"
          onClick={() => router.push("/app/engagement")}
          className="min-h-12 w-full rounded-full bg-[var(--secondary-container)] text-sm font-semibold text-[color:var(--on-secondary-container)]"
        >
          {t("m.engagement_protect_streak")}
        </button>
      ) : null}

      <SettingsSection title={t("m.profile_section_account")}>
        <MenuRow icon="edit" href="/app/profile/edit" title={t("m.profile_menu_edit_title")} subtitle={t("m.profile_menu_edit_subtitle")} />
        <MenuRow icon="phone" href="/app/profile/edit#phone" title={t("m.profile_menu_phone_number_title")} subtitle={phone || undefined} />
        <MenuRow icon="id" href="/app/profile/edit#kyc" title={t("m.profile_menu_identity_title")} subtitle={t("m.profile_menu_identity_subtitle")} />
      </SettingsSection>

      <SettingsSection title={t("m.profile_section_activity")}>
        <MenuRow icon="explore" href="/app/discover" title={t("m.profile_menu_discover_title")} subtitle={t("m.profile_menu_discover_subtitle")} />
        <MenuRow icon="pay" href="/app/payments" title={t("m.profile_menu_pay_title")} subtitle={t("m.profile_menu_pay_subtitle")} />
        <MenuRow icon="people" href="/app/tontines" title={t("m.profile_menu_tontines_title")} subtitle={t("m.profile_menu_tontines_subtitle")} />
        <MenuRow icon="trophy" href="/app/engagement" title={t("m.profile_menu_rewards_title")} subtitle={t("m.profile_menu_rewards_subtitle")} />
        <MenuRow icon="report" href="/app/reports" title={t("m.profile_menu_reports_title")} subtitle={t("m.profile_menu_reports_subtitle")} />
        <MenuRow icon="gift" href="/app/referral" title={t("m.profile_menu_referral_title")} subtitle={t("m.profile_menu_referral_subtitle")} />
        <MenuRow icon="mail" href="/app/invitations" title={t("m.parity_a_menu_invitations_title")} subtitle={t("m.parity_a_menu_invitations_subtitle")} />
        {canScan ? (
          <MenuRow icon="qr" onClick={() => setScanning(true)} title={t("m.scan_qr_cta")} subtitle={t("m.scan_qr_subtitle")} />
        ) : null}
      </SettingsSection>

      <SettingsSection title={t("m.profile_section_preferences")}>
        <MenuRow icon="bell" href="/app/notifications" title={t("m.profile_menu_alerts_inbox_title")} subtitle={t("m.profile_menu_alerts_inbox_subtitle")} />
        <MenuRow icon="tune" href="/app/profile/edit#alerts" title={t("m.profile_menu_alerts_prefs_title")} subtitle={t("m.profile_menu_alerts_prefs_subtitle")} />
        <MenuRow icon="language" title={t("m.language")} trailing={<LocaleSwitcher compact showCountry={false} />} />
        <MenuRow icon="palette" title={t("m.theme_title")} trailing={<ThemeSwitcher compact />} />
        <MenuRow
          icon="paste"
          title={t("m.clipboard_watch_title")}
          subtitle={t(clipWatch ? "m.clipboard_watch_on" : "m.clipboard_watch_off")}
          trailing={
            <input
              type="checkbox"
              role="switch"
              aria-label={t("m.clipboard_watch_title")}
              className="h-5 w-5 accent-[#3c4a99]"
              checked={clipWatch}
              onChange={(e) => {
                localStorage.setItem(CLIP_WATCH, e.target.checked ? "1" : "0");
                setClipWatch(e.target.checked);
              }}
            />
          }
        />
        <MenuRow icon="tune" href="/app/profile/native" title={t("m.settings")} subtitle={t("m.profile_menu_settings_subtitle")} />
      </SettingsSection>

      <SettingsSection title={t("m.profile_section_help")}>
        <MenuRow icon="help" href="/app/support" title={t("m.profile_menu_help_title")} subtitle={t("m.profile_menu_help_subtitle")} />
        <MenuRow icon="support" href="/app/support" title={t("m.profile_menu_tickets_title")} subtitle={t("m.profile_menu_tickets_subtitle")} />
      </SettingsSection>

      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (window.confirm(t("m.profile_logout_dialog_message"))) void logout();
        }}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#c0392b]/50 text-sm font-semibold text-[#c0392b]"
      >
        <Icon name="logout" className="h-5 w-5" />
        {t("m.profile_logout_button")}
      </button>

      <QrScanner
        open={scanning}
        onClose={() => setScanning(false)}
        onResult={(value) => {
          const route = inviteRouteFromText(value, [window.location.host]);
          if (route) router.push(route);
          else pushToast(t("m.scan_qr_invalid"), "warn");
        }}
      />
    </div>
  );
}
