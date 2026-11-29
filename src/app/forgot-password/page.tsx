"use client";

/** `ForgotPasswordScreen` (app Android). */

import Link from "next/link";
import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { COUNTRY_META } from "@/lib/i18n/config";
import { countryFromPhoneInput } from "@/lib/phone-country";
import {
  forgotPassword,
  PublicAuthError,
  resetPassword,
} from "@/lib/public-auth";
import { useOtpResendCooldown } from "@/lib/use-otp-resend-cooldown";
import {
  MIN_PASSWORD,
  cleanOtp,
  cleanPhone,
  countdown,
} from "@/lib/auth-form";
import {
  AuthButton,
  AuthField,
  AuthScaffold,
  CountryField,
  PasswordField,
} from "@/components/mobile/auth";
import { MButton } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";
import { IconCheckCircle } from "@/components/mobile/material";

type Otp = { requestId: string; expiresIn: number; devCode?: string };

export default function ForgotPasswordPage() {
  const { t, country, setCountry } = useI18n();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState<Otp | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const refs = {
    phone: useRef<HTMLInputElement>(null),
    code: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  };
  const { secondsLeft, canResend, arm } = useOtpResendCooldown();

  const errors = {
    phone: phone.trim() ? null : t("m.parity_g_err_phone_required"),
    code: code.length === 6 ? null : t("m.parity_g_err_otp_incomplete"),
    password: password.length < MIN_PASSWORD ? t("m.parity_g_err_password_short") : null,
    confirm: password === confirm ? null : t("m.parity_g_err_password_mismatch"),
  };

  const run = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof PublicAuthError ? e.message : t("common.error"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const res = await forgotPassword(phone.trim(), country);
      setOtp({
        requestId: res.requestId ?? "",
        expiresIn: res.expiresIn ?? 0,
        devCode: res.devCode,
      });
      setCode(res.devCode?.length === 6 ? res.devCode : "");
      arm(res.resendAfter);
      setShowErrors(false);
      setTimeout(() => refs.code.current?.focus(), 0);
    });

  const back = () => {
    setOtp(null);
    setCode("");
    setShowErrors(false);
    setError(null);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const keys = otp ? (["code", "password", "confirm"] as const) : (["phone"] as const);
    const first = keys.find((key) => errors[key]);
    if (first) {
      setShowErrors(true);
      refs[first].current?.focus();
      return;
    }
    if (!otp) {
      void sendCode();
      return;
    }
    void run(async () => {
      await resetPassword({
        phone: phone.trim(),
        otpRequestId: otp.requestId,
        otpCode: code,
        newPassword: password,
        country,
      });
      setDone(true);
    });
  };

  return (
    <AuthScaffold
      title={t("m.forgot_password_title")}
      subtitle={
        done
          ? undefined
          : t(otp ? "m.forgot_password_step_reset" : "m.forgot_password_step_phone")
      }
      back="/login"
      onBack={otp && !done ? back : undefined}
    >
      {done ? (
        <div className="space-y-6">
          <div role="status" className="flex flex-col items-center gap-4 pt-4 text-center">
            <IconCheckCircle className="h-[72px] w-[72px] text-[#27ae60]" />
            <h2 className="text-base font-medium text-ink">{t("m.forgot_password_success")}</h2>
          </div>
          <Link
            href={`/login?phone=${encodeURIComponent(phone.trim())}&mode=password`}
            className="native-pressable flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-brand-500 text-base font-semibold text-white"
          >
            {t("m.login_switch_to_login")}
          </Link>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={submit} noValidate>
          {!otp ? (
            <>
              <CountryField value={country} onChange={setCountry} disabled={busy} />
              <AuthField
                ref={refs.phone}
                label={t("m.login_phone")}
                placeholder={`${COUNTRY_META[country].dial} ${t("m.login_phone_placeholder")}`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  const next = cleanPhone(e.target.value);
                  setPhone(next);
                  setError(null);
                  const inferred = countryFromPhoneInput(next);
                  if (inferred && inferred !== country) setCountry(inferred);
                }}
                error={errors.phone}
                showError={showErrors}
              />
            </>
          ) : (
            <>
              {otp.devCode ? (
                <p role="status" className="text-xs text-brand-600">
                  {t("m.login_otp_dev_code_hint", { a: otp.devCode })}
                </p>
              ) : null}
              <AuthField ref={refs.code} label={t("m.login_otp_code")} inputMode="numeric" autoComplete="one-time-code" className="tracking-[0.35em]" value={code} onChange={(e) => { setCode(cleanOtp(e.target.value)); setError(null); }} error={errors.code} showError={showErrors} hint={otp.expiresIn > 0 ? t("m.login_otp_valid_for", { a: Math.ceil(otp.expiresIn / 60) }) : undefined} />
              <PasswordField ref={refs.password} label={t("m.new_password")} autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }} error={errors.password} showError={showErrors} hint={t("m.parity_g_password_hint")} />
              <PasswordField ref={refs.confirm} label={t("m.parity_g_confirm_password")} autoComplete="new-password" value={confirm} onChange={(e) => { setConfirm(e.target.value); setError(null); }} error={errors.confirm} showError={showErrors} />
            </>
          )}

          <div className="pt-2">
            <AuthButton busy={busy} disabled={busy}>
              {t(otp ? "m.forgot_password_confirm" : "m.forgot_password_send_otp")}
            </AuthButton>
          </div>

          {otp ? (
            <>
              <MButton variant="text" className="w-full" disabled={busy || !canResend} onClick={() => void sendCode()}>
                {canResend
                  ? t("m.login_resend_otp")
                  : t("m.login_resend_otp_in", { a: countdown(secondsLeft) })}
              </MButton>
              <MButton variant="text" className="w-full" disabled={busy} onClick={back}>
                {t("m.login_otp_change_phone")}
              </MButton>
            </>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </form>
      )}
    </AuthScaffold>
  );
}
