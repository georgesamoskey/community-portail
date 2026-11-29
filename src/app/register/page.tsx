"use client";

/** `LoginScreen(isRegister = true)` (app Android). */

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useI18n } from "@/lib/i18n/context";
import { COUNTRY_META, type CountryCode } from "@/lib/i18n/config";
import { countryFromPhoneInput } from "@/lib/phone-country";
import { countryOptions } from "@/lib/country-flag";
import {
  PublicAuthError,
  registerAccount,
  requestOtp,
  resendOtp,
} from "@/lib/public-auth";
import { useOtpResendCooldown } from "@/lib/use-otp-resend-cooldown";
import {
  MIN_PASSWORD,
  cleanOtp,
  cleanPhone,
  cleanReferral,
  countdown,
  phoneValidFor,
} from "@/lib/auth-form";
import { saveSessionHint } from "@/lib/session-hint";
import {
  AuthButton,
  AuthField,
  AuthScaffold,
  CountryField,
  PasswordField,
  PasswordStrength,
  SectionLabel,
} from "@/components/mobile/auth";
import { MButton, buttonClass } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

type Otp = { requestId: string; expiresIn: number; devCode?: string };

function RegisterInner() {
  const { t, country, setCountry } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const inviteToken = (params.get("invite") ?? "").trim();
  const linkCode = cleanReferral(params.get("ref") ?? "");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState(params.get("phone") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [referral, setReferral] = useState(linkCode);
  const [referrer, setReferrer] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [otp, setOtp] = useState<Otp | null>(null);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteTitle, setInviteTitle] = useState<string | null>(null);
  const lock = useRef(false);
  const refs = {
    first: useRef<HTMLInputElement>(null),
    last: useRef<HTMLInputElement>(null),
    phone: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
    code: useRef<HTMLInputElement>(null),
  };
  const { secondsLeft, canResend, arm } = useOtpResendCooldown();

  const queryCountry = params.get("country");
  useEffect(() => {
    if (queryCountry) setCountry(queryCountry as CountryCode);
  }, [queryCountry, setCountry]);

  useEffect(() => {
    if (!inviteToken) return;
    let cancelled = false;
    void fetch(`/api/public/invitations/${encodeURIComponent(inviteToken)}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { contributionTitle?: string };
        if (!cancelled && data.contributionTitle) setInviteTitle(data.contributionTitle);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [inviteToken]);

  useEffect(() => {
    if (!linkCode) return;
    let cancelled = false;
    void fetch(`/api/public/referral/${encodeURIComponent(linkCode)}`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { found?: boolean; inviterLabel?: string };
        if (!cancelled && data.found !== false) setReferrer(data.inviterLabel ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [linkCode]);

  const countryName = countryOptions().find((o) => o.code === country)?.name ?? country;
  const errors = {
    first: firstName.trim() ? null : t("m.parity_g_err_first_name"),
    last: lastName.trim() ? null : t("m.parity_g_err_last_name"),
    phone: !phone.trim()
      ? t("m.parity_g_err_phone_required")
      : phoneValidFor(phone, country)
        ? null
        : t("m.parity_g_err_phone_invalid", { a: countryName }),
    password: password.length < MIN_PASSWORD ? t("m.parity_g_err_password_short") : null,
    confirm: password === confirm ? null : t("m.parity_g_err_password_mismatch"),
    code: !otp || code.length === 6 ? null : t("m.parity_g_err_otp_incomplete"),
  };

  const resetOtp = () => {
    setOtp(null);
    setCode("");
  };

  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError(null);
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

  const sendCode = (previous?: string) =>
    run(async () => {
      const res = previous
        ? await resendOtp(phone.trim(), previous, country)
        : await requestOtp(phone.trim(), country);
      setOtp({
        requestId: res.requestId,
        expiresIn: res.expiresIn ?? 0,
        devCode: res.devCode,
      });
      setCode(res.devCode?.length === 6 ? res.devCode : "");
      arm(res.resendAfter);
      setShowErrors(false);
      setTimeout(() => refs.code.current?.focus(), 0);
    });

  const create = (requestId: string) =>
    run(async () => {
      await registerAccount({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        password,
        country,
        otpRequestId: requestId,
        otpCode: code,
        referralCode: referral || undefined,
        inviteToken: inviteToken || undefined,
      });
      const after = inviteToken
        ? `/invite/${encodeURIComponent(inviteToken)}?joined=1`
        : "/app";
      const login = await signIn("password", {
        phone: phone.trim(),
        password,
        country,
        redirect: false,
        callbackUrl: after,
      }).catch(() => null);
      if (!login || login.error) {
        router.replace(
          `/login?registered=1&phone=${encodeURIComponent(phone.trim())}${
            inviteToken ? `&callbackUrl=${encodeURIComponent(after)}` : ""
          }`,
        );
        return;
      }
      saveSessionHint({ phone: phone.trim(), country });
      window.location.href = after;
      await new Promise((resolve) => setTimeout(resolve, 8000));
    });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const first = (["first", "last", "phone", "password", "confirm", "code"] as const).find(
      (key) => errors[key],
    );
    if (first) {
      setShowErrors(true);
      refs[first].current?.focus();
      return;
    }
    if (otp) void create(otp.requestId);
    else void sendCode();
  };

  const step = otp ? 2 : 1;

  return (
    <AuthScaffold
      title={t("m.login_title_register")}
      subtitle={t("m.login_subtitle_register")}
      back="/login"
    >
      <form className="space-y-3" onSubmit={submit} noValidate>
        <div aria-label={t("m.parity_g_step_format", { a: step, b: 2 })} role="group">
          <div className="flex gap-1.5" aria-hidden>
            <span className="h-1 flex-1 rounded-full bg-brand-500" />
            <span className={`h-1 flex-1 rounded-full ${step === 2 ? "bg-brand-500" : "bg-[var(--outline-variant)]"}`} />
          </div>
          <p className="mt-1.5 text-xs text-ink-mute">
            {`${t("m.parity_g_step_format", { a: step, b: 2 })} · ${t(step === 1 ? "m.parity_g_step_info" : "m.parity_g_step_verify")}`}
          </p>
        </div>

        {inviteToken ? (
          <Notice tone="ok">
            {inviteTitle
              ? t("invite.registerBanner", { title: inviteTitle })
              : t("invite.registerBannerGeneric")}
          </Notice>
        ) : null}

        <SectionLabel>{t("m.parity_g_section_identity")}</SectionLabel>
        <AuthField ref={refs.first} label={t("m.login_first_name")} autoComplete="given-name" autoCapitalize="words" value={firstName} onChange={(e) => edit(setFirstName)(e.target.value)} error={errors.first} showError={showErrors} />
        <AuthField ref={refs.last} label={t("m.login_last_name")} autoComplete="family-name" autoCapitalize="words" value={lastName} onChange={(e) => edit(setLastName)(e.target.value)} error={errors.last} showError={showErrors} />

        <SectionLabel>{t("m.parity_g_section_phone")}</SectionLabel>
        <CountryField
          value={country}
          disabled={busy}
          onChange={(next) => {
            setCountry(next);
            resetOtp();
          }}
        />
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
            edit(setPhone)(next);
            const inferred = countryFromPhoneInput(next);
            if (inferred && inferred !== country) setCountry(inferred);
            if (otp) resetOtp();
          }}
          error={errors.phone}
          showError={showErrors}
          hint={errors.phone ? undefined : t("m.parity_g_phone_ok")}
          ok
        />

        <SectionLabel>{t("m.parity_g_section_security")}</SectionLabel>
        <PasswordField ref={refs.password} label={t("m.login_password")} autoComplete="new-password" value={password} onChange={(e) => edit(setPassword)(e.target.value)} error={errors.password} showError={showErrors} hint={t("m.parity_g_password_hint")} />
        <PasswordStrength password={password} />
        <PasswordField ref={refs.confirm} label={t("m.parity_g_confirm_password")} autoComplete="new-password" value={confirm} onChange={(e) => edit(setConfirm)(e.target.value)} error={errors.confirm} showError={showErrors} />

        <SectionLabel>{t("m.parity_g_section_referral")}</SectionLabel>
        <AuthField
          label={t("m.login_referral_code")}
          placeholder={t("m.login_referral_code_hint")}
          autoCapitalize="characters"
          autoComplete="off"
          value={referral}
          onChange={(e) => edit(setReferral)(cleanReferral(e.target.value))}
          hint={
            referral && referral === linkCode
              ? referrer
                ? t("m.login_referral_invited_by", { a: referrer })
                : `${t("m.login_referral_prefilled_hint")} · ${t("m.parity_g_referral_edit")}`
              : undefined
          }
          ok
        />

        {otp ? (
          <div className="space-y-2 pt-2">
            <p role="status" className="text-xs text-ink-mute">{t("m.login_otp_sent_hint")}</p>
            {otp.devCode ? (
              <p role="status" className="text-xs text-brand-600">
                {t("m.login_otp_dev_code_hint", { a: otp.devCode })}
              </p>
            ) : null}
            <AuthField ref={refs.code} label={t("m.login_otp_code")} placeholder="••••••" inputMode="numeric" autoComplete="one-time-code" className="tracking-[0.35em]" value={code} onChange={(e) => edit(setCode)(cleanOtp(e.target.value))} error={errors.code} showError={showErrors} />
            <MButton variant="text" onClick={() => { resetOtp(); refs.phone.current?.focus(); }}>
              {t("m.login_otp_change_phone")}
            </MButton>
          </div>
        ) : null}

        {error ? <Notice tone="error">{error}</Notice> : null}

        <div className="pt-2">
          <AuthButton busy={busy} disabled={busy}>
            {t(otp ? "m.login_button_register" : "m.login_button_request_otp")}
          </AuthButton>
        </div>

        {otp ? (
          <>
            {otp.expiresIn > 0 ? (
              <p className="text-center text-xs text-ink-mute">
                {t("m.login_otp_valid_for", { a: Math.ceil(otp.expiresIn / 60) })}
              </p>
            ) : null}
            <MButton variant="text" className="w-full" disabled={busy || !canResend} onClick={() => void sendCode(otp.requestId)}>
              {canResend
                ? t("m.login_resend_otp")
                : t("m.login_resend_otp_in", { a: countdown(secondsLeft) })}
            </MButton>
          </>
        ) : null}
      </form>

      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1 text-sm text-ink-mute">
        {t("m.login_already_registered")}
        <Link href="/login" className={`${buttonClass("text")} !font-bold`}>
          {t("m.login_switch_to_login")}
        </Link>
      </p>
      <p className="mt-2 text-center text-xs text-ink-mute">{t("m.login_privacy")}</p>
    </AuthScaffold>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="auth-halo min-h-dvh" />}>
      <RegisterInner />
    </Suspense>
  );
}
