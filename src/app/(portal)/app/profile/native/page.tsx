"use client";

/**
 * Paramètres de cet appareil, au format des listes de `ProfileSummary`
 * (app Android) : apparence, alertes, verrouillage et stockage.
 */

import { useI18n } from "@/lib/i18n/context";
import { requestPersistentStorage } from "@/lib/native";
import {
  SessionLockSettings,
  WebPushSettings,
} from "@/components/security-gates";
import { PinLockSettings } from "@/components/native-pro";
import { ThemeSwitcher } from "@/components/native-plus";
import { pushToast } from "@/components/native-ux";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { MenuRow, SettingsSection } from "@/components/mobile/settings";

export default function SettingsPage() {
  const { t } = useI18n();

  const keepData = () =>
    void requestPersistentStorage().then((ok) =>
      pushToast(t(ok ? "native.ok" : "native.unsupported"), ok ? "ok" : "warn"),
    );

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={t("m.settings")} back="/app/profile" />

      <SettingsSection title={t("m.profile_section_preferences")}>
        <MenuRow icon="language" title={t("m.language")} trailing={<LocaleSwitcher compact showCountry={false} />} />
        <MenuRow icon="palette" title={t("m.theme_title")} trailing={<ThemeSwitcher compact />} />
        <MenuRow icon="tune" href="/app/profile/alerts" title={t("m.profile_menu_alerts_prefs_title")} subtitle={t("m.profile_menu_alerts_prefs_subtitle")} />
      </SettingsSection>

      <SettingsSection title={t("security.pushTitle")}>
        <div className="p-4">
          <WebPushSettings />
        </div>
      </SettingsSection>

      <SettingsSection title={t("security.lockTitle")}>
        <SessionLockSettings />
        <PinLockSettings />
      </SettingsSection>

      <SettingsSection title="Akiba One">
        <MenuRow icon="report" onClick={keepData} title={t("native.persistStorage")} />
      </SettingsSection>
    </div>
  );
}
