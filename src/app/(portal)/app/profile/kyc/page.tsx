"use client";

/** `KycScreen` (app Android). */

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useAction } from "@/lib/use-action";
import { useProfile } from "@/lib/use-profile";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons } from "@/components/mobile/material";
import { MButton, MField } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

export default function KycPage() {
  const { t } = useI18n();
  const { profile, loading, error, reload } = useProfile();
  const action = useAction();
  const [fullName, setFullName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const filled = useRef(false);

  useEffect(() => {
    if (!profile || filled.current) return;
    filled.current = true;
    setFullName(`${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim());
  }, [profile]);

  const status = (profile?.kycStatus ?? "none").toLowerCase();
  const canSubmit = status === "none" || status === "rejected";
  const valid = fullName.trim().length >= 3 && idNumber.trim().length >= 4;

  const submit = () =>
    void action.mutate(
      "/users/me/kyc",
      {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          idNumber: idNumber.trim(),
        }),
      },
      { success: t("m.kyc_submitted"), onDone: () => void reload() },
    );

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={t("m.kyc_title")} back="/app/profile" />

      {loading ? <CardSkeletons n={1} /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {action.success ? <Notice tone="ok">{action.success}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}

      {profile ? (
        <>
          <p className="px-1 text-base font-semibold text-ink">
            {t("m.kyc_status_label", { a: status })}
          </p>
          {status === "verified" ? (
            <Notice tone="ok">{t("m.kyc_already_verified")}</Notice>
          ) : null}
          {status === "pending" && !action.success ? (
            <Notice tone="warn">{t("m.kyc_submitted")}</Notice>
          ) : null}
          {canSubmit ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid) submit();
              }}
            >
              <MField label={t("m.kyc_full_name")}>
                <input className="m-input" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </MField>
              <MField label={t("m.kyc_id_number")}>
                <input className="m-input" autoComplete="off" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
              </MField>
              <MButton type="submit" className="w-full" disabled={!valid || action.busy}>
                {t("m.kyc_submit")}
              </MButton>
            </form>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
