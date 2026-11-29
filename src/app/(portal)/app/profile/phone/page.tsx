"use client";

/** `PhoneVerificationScreen` (app Android). */

import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useAction } from "@/lib/use-action";
import { useProfile } from "@/lib/use-profile";
import { isPhoneVerified } from "@/lib/profile";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons } from "@/components/mobile/material";
import { MButton, MField } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

export default function PhoneVerificationPage() {
  const { t } = useI18n();
  const { profile, loading, error, reload } = useProfile();
  const action = useAction();
  const [code, setCode] = useState("");
  const verified = isPhoneVerified(profile);
  const phone = profile?.phone ?? profile?.phoneNumber ?? "—";

  const send = () =>
    void action.mutate(
      "/users/profile/phone/send-verification",
      { method: "POST" },
      { success: t("profile.otpSent"), celebrate: false },
    );

  const verify = () =>
    void action.mutate(
      "/users/profile/phone/verify",
      { method: "POST", body: JSON.stringify({ code }) },
      { success: t("profile.phoneVerified"), onDone: () => void reload() },
    );

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={t("m.phone_verify_screen_title")} back="/app/profile" />

      {loading ? <CardSkeletons n={1} /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {profile ? (
        <>
          <p className="px-1 text-base font-semibold text-ink">
            {t("m.phone_verify_phone_label", { a: phone })}
          </p>
          <Notice tone={verified ? "ok" : "warn"}>
            {t(verified ? "m.phone_verify_status_verified" : "m.phone_verify_status_unverified")}
          </Notice>
          {action.success ? <Notice tone="ok">{action.success}</Notice> : null}
          {action.error ? <Notice tone="error">{action.error}</Notice> : null}
          {!verified ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === 6) verify();
              }}
            >
              <MButton variant="outlined" className="w-full" disabled={action.busy} onClick={send}>
                {t("m.phone_verify_send_code")}
              </MButton>
              <MField label={t("m.phone_verify_code_label")}>
                <input
                  className="m-input text-center font-mono tracking-[0.4em]"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </MField>
              <MButton type="submit" className="w-full" disabled={code.length !== 6 || action.busy}>
                {t("m.phone_verify_submit")}
              </MButton>
              <p className="px-1 text-xs text-ink-mute">{t("m.phone_verify_help")}</p>
            </form>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
