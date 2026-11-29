"use client";

/** `NotificationSettingsScreen` (app Android) : chaque bascule est enregistrée. */

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { bffFetch } from "@/lib/bff-fetch";
import { useBff } from "@/lib/use-bff";
import {
  alertPatch,
  readAlerts,
  type Alerts,
  type RawAlertSettings,
} from "@/lib/notification-settings";
import { WebPushSettings } from "@/components/security-gates";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons } from "@/components/mobile/material";
import { SettingsSection } from "@/components/mobile/settings";
import { SwitchRow } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

export default function AlertSettingsPage() {
  const { t } = useI18n();
  const settings = useBff<RawAlertSettings>("/notifications/settings");
  const [raw, setRaw] = useState<RawAlertSettings | null>(null);
  /** Valeurs affichées pendant l'enregistrement. */
  const [pending, setPending] = useState<Partial<Alerts>>({});
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings.data) setRaw(settings.data);
  }, [settings.data]);

  const values = raw ? { ...readAlerts(raw), ...pending } : null;

  const toggle = async (key: keyof Alerts, value: boolean) => {
    if (!raw || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    setPending({ [key]: value });
    try {
      const saved = await bffFetch<RawAlertSettings>("/notifications/settings", {
        method: "PUT",
        body: JSON.stringify(alertPatch(raw, key, value)),
      });
      setRaw(saved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending({});
      saving.current = false;
      setBusy(false);
    }
  };

  const row = (
    key: keyof Alerts,
    title: string,
    subtitle?: string,
    needsPush?: boolean,
  ) => (
    <SwitchRow
      title={title}
      subtitle={subtitle}
      checked={Boolean(values?.[key]) && (!needsPush || Boolean(values?.push))}
      disabled={busy || (needsPush && !values?.push)}
      onChange={(next) => void toggle(key, next)}
    />
  );

  const m = (key: string) => t(`m.notification_settings_${key}`);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={m("title")} back="/app/profile" />

      <p className="px-1 text-sm text-ink-mute">{m("intro")}</p>
      {settings.loading ? <CardSkeletons /> : null}
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {values ? (
        <>
          <SettingsSection title={m("section_channels")}>
            {row("push", m("push"), m("push_hint"))}
            {row("inApp", t("m.profile_menu_alerts_inbox_title"))}
            {row("email", t("common.email"))}
            {row("sms", "SMS")}
          </SettingsSection>

          <SettingsSection title={m("section_types")}>
            {row("chat", m("chat"), m("chat_hint"), true)}
            {row("cotisations", m("cotisations"), m("cotisations_hint"), true)}
            {row("tontines", m("tontines"), m("tontines_hint"), true)}
            {row("deadlines", m("deadlines"), m("deadlines_hint"), true)}
          </SettingsSection>

          <SettingsSection title={m("section_quiet")}>
            {row(
              "quiet",
              m("quiet_hours"),
              t("m.notification_settings_quiet_hours_hint", {
                a: values.quietStart,
                b: values.quietEnd,
              }),
            )}
            {row("dnd", m("dnd"), m("dnd_hint"))}
            {row("weekly", m("digest"), m("digest_hint"))}
            {row("daily", t("m.parity_d_digest_daily"), t("m.parity_d_digest_daily_hint"))}
          </SettingsSection>

          <p className="px-1 text-xs text-ink-mute">{m("mute_hint")}</p>
        </>
      ) : null}

      {/* Autorisation du navigateur, propre au portail. */}
      <div className="m-card p-4">
        <WebPushSettings />
      </div>
    </div>
  );
}
