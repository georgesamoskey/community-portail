"use client";

/** `LoginScreen` et `SessionExpiredScreen` (app Android). */

import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { COUNTRY_META, type CountryCode } from "@/lib/i18n/config";
import { countryFromPhoneInput } from "@/lib/phone-country";
import { PublicAuthError, requestOtp, resendOtp } from "@/lib/public-auth";
import { useOtpResendCooldown } from "@/lib/use-otp-resend-cooldown";
import {
  MIN_PASSWORD,
  cleanOtp,
  cleanPhone,
  countdown,
  maskPhone,
  otpFromText,
  safeCallback,
} from "@/lib/auth-form";
import {
  readSessionHint,
  saveSessionHint,
  type SessionHint,
} from "@/lib/session-hint";
import { hasSeenOnboarding } from "@/lib/retention";
import {
  AuthButton,
  AuthField,
  AuthScaffold,
  CountryField,
  PasswordField,
} from "@/components/mobile/auth";
import { MButton, buttonClass } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

type Otp = { requestId: string; expiresIn: number; devCode?: string };

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const callbackUrl = safeCallback(params.get("callbackUrl"));
  const { t, country, setCountry } = useI18n();
  const registered = params.get("registered") === "1";
  const [useOtp, setUseOtp] = useState(
    !registered && params.get("mode") !== "password",
  );
  const [phone, setPhone] = useState(params.get("phone") ?? "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [otp, setOtp] = useState<Otp | null>(null);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  /** Compte à reconnecter après une session expirée. */
  const [hint, setHint] = useState<SessionHint | null>(null);
  const lock = useRef(false);
  const phoneRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const { secondsLeft, canResend, arm } = useOtpResendCooldown();

  const queryCountry = params.get("country");
  useEffect(() => {
    if (queryCountry) setCountry(queryCountry as CountryCode);
  }, [queryCountry, setCountry]);

  useEffect(() => {
    setCanPaste(Boolean(navigator.clipboard?.readText));
    if (params.get("expired") === "1") {
      setHint(readSessionHint());
      return;
    }
    // Premier lancement : présentation avant la connexion, sauf lien précis.
    const plain =
      /^\/app\/?(\?|$)/.test(callbackUrl) &&
      !["phone", "error", "registered"].some((key) => params.has(key));
    if (plain && !hasSeenOnboarding()) router.replace("/onboarding");
  }, [params, callbackUrl, router]);

  const accountCountry = countryFromPhoneInput(phone) ?? country;
  const verifying = useOtp && otp !== null;

  const resetOtp = () => {
    setOtp(null);
    setCode("");
    setError(null);
    setShowErrors(false);
  };

  const changePhone = (raw: string) => {
    const next = cleanPhone(raw);
    setPhone(next);
    const inferred = countryFromPhoneInput(next);
    if (inferred && inferred !== country) setCountry(inferred);
    if (otp) resetOtp();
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
        ? await resendOtp(phone.trim(), previous, accountCountry)
        : await requestOtp(phone.trim(), accountCountry);
      setOtp({
        requestId: res.requestId,
        expiresIn: res.expiresIn ?? 0,
        devCode: res.devCode,
      });
      // Sans SMS (mode test), le serveur renvoie le code.
      setCode(res.devCode?.length === 6 ? res.devCode : "");
      arm(res.resendAfter);
      setShowErrors(false);
      setTimeout(() => codeRef.current?.focus(), 0);
    });

  const connect = (
    provider: "otp" | "password",
    values: Record<string, string>,
    account: SessionHint,
  ) =>
    run(async () => {
      const res = await signIn(provider, {
        ...values,
        phone: account.phone,
        country: account.country,
        redirect: false,
        callbackUrl,
      });
      if (res?.error) {
        setError(
          t(res.code === "phone_country" ? "auth.phoneCountry" : "auth.invalidCredentials"),
        );
        return;
      }
      saveSessionHint(account);
      const saved = await fetch("/api/eagaseke/users/profile", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: { country: account.country } }),
      })
        .then((r) => r.json() as Promise<{ firstName?: string }>)
        .catch(() => null);
      // Pour saluer par le prénom si la session expire.
      const first = saved?.firstName ?? (account.phone === hint?.phone ? hint.name : undefined);
      if (first) saveSessionHint({ ...account, name: first });
      window.location.href = callbackUrl;
      // Le bouton reste occupé pendant le changement de page.
      await new Promise((resolve) => setTimeout(resolve, 8000));
    });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const invalid = !phone.trim()
      ? phoneRef
      : !useOtp && password.length < MIN_PASSWORD
        ? passwordRef
        : verifying && code.length !== 6
          ? codeRef
          : null;
    if (invalid) {
      setShowErrors(true);
      invalid.current?.focus();
      return;
    }
    const account = { phone: phone.trim(), country: accountCountry };
    if (!useOtp) void connect("password", { password }, account);
    else if (otp) void connect("otp", { code, requestId: otp.requestId }, account);
    else void sendCode();
  };

  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => "");
    const found = otpFromText(text);
    if (found) setCode(found);
  };

  if (hint) {
    const known = hint.country as CountryCode;
    return (
      <AuthScaffold
        title={t("m.reauth_greeting", { a: hint.name?.split(" ")[0] || maskPhone(hint.phone, known) })}
        subtitle={t("m.reauth_subtitle")}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (password.length >= MIN_PASSWORD) void connect("password", { password }, hint);
          }}
        >
          <p className="flex flex-wrap gap-2">
            <span className="rounded-full bg-[#d4a017]/15 px-3 py-1 text-xs font-semibold text-[#8a6910] dark:text-[#f0c040]">
              {t("m.reauth_eyebrow")}
            </span>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              {maskPhone(hint.phone, known)}
            </span>
          </p>
          <PasswordField
            label={t("m.login_password")}
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
          />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <AuthButton busy={busy} disabled={busy || password.length < MIN_PASSWORD}>
            {t("m.reauth_unlock")}
          </AuthButton>
          <MButton
            variant="text"
            className="w-full"
            disabled={busy}
            onClick={() => {
              saveSessionHint(null);
              setHint(null);
              setPassword("");
              setError(null);
            }}
          >
            {t("m.reauth_not_you")}
          </MButton>
        </form>
      </AuthScaffold>
    );
  }

  const urlError = params.get("error")
    ? t(params.get("code") === "phone_country" ? "auth.phoneCountry" : "auth.invalidCredentials")
    : null;
  const label = !useOtp
    ? "m.login_button_login"
    : otp
      ? "m.login_button_verify_otp"
      : "m.login_button_request_otp";

  return (
    <AuthScaffold title={t("m.login_title_login")} subtitle={t("m.login_subtitle_login")}>
      <div role="tablist" className="mb-4 flex gap-1 rounded-2xl bg-[var(--surface-variant)] p-1">
        {([true, false] as const).map((value) => (
          <button
            key={String(value)}
            type="button"
            role="tab"
            aria-selected={useOtp === value}
            disabled={busy}
            onClick={() => {
              if (useOtp === value) return;
              setUseOtp(value);
              setPassword("");
              resetOtp();
            }}
            className={`min-h-11 flex-1 rounded-xl px-2 text-sm font-semibold ${
              useOtp === value ? "bg-surface text-brand-700 shadow-soft" : "text-ink-mute"
            }`}
          >
            {t(value ? "m.login_switch_to_otp" : "m.login_switch_to_password")}
          </button>
        ))}
      </div>

      <form className="space-y-3" onSubmit={submit} noValidate>
        {registered ? <Notice tone="ok">{t("auth.registeredOk")}</Notice> : null}
        {params.get("expired") === "1" ? <Notice tone="warn">{t("auth.sessionExpired")}</Notice> : null}

        <CountryField value={country} onChange={(next) => { setCountry(next); resetOtp(); }} disabled={busy} />
        <AuthField
          ref={phoneRef}
          label={t("m.login_phone")}
          placeholder={`${COUNTRY_META[country].dial} ${t("m.login_phone_placeholder")}`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => changePhone(e.target.value)}
          error={phone.trim() ? null : t("m.parity_g_err_phone_required")}
          showError={showErrors}
        />

        {!useOtp ? (
          <>
            <PasswordField
              ref={passwordRef}
              label={t("m.login_password")}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              error={password.length < MIN_PASSWORD ? t("m.parity_g_err_password_short") : null}
              showError={showErrors}
            />
            <p className="text-right">
              <Link href="/forgot-password" className={buttonClass("text")}>
                {t("m.forgot_password_link")}
              </Link>
            </p>
          </>
        ) : otp ? (
          <div className="space-y-2">
            <p role="status" className="text-xs text-ink-mute">{t("m.login_otp_sent_hint")}</p>
            {otp.devCode ? (
              <p role="status" className="text-xs text-brand-600">
                {t("m.login_otp_dev_code_hint", { a: otp.devCode })}
              </p>
            ) : null}
            <AuthField
              ref={codeRef}
              label={t("m.login_otp_code")}
              placeholder="••••••"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="tracking-[0.35em]"
              value={code}
              onChange={(e) => {
                setCode(cleanOtp(e.target.value));
                setError(null);
              }}
              error={code.length === 6 ? null : t("m.parity_g_err_otp_incomplete")}
              showError={showErrors}
            />
            <div className="flex flex-wrap gap-1">
              {canPaste ? (
                <MButton variant="text" onClick={() => void paste()}>{t("m.login_otp_paste")}</MButton>
              ) : null}
              <MButton variant="text" onClick={() => { resetOtp(); phoneRef.current?.focus(); }}>
                {t("m.login_otp_change_phone")}
              </MButton>
            </div>
          </div>
        ) : (
          <p className="text-xs text-ink-mute">{t("m.login_otp_request_hint")}</p>
        )}

        {error ?? urlError ? <Notice tone="error">{error ?? urlError}</Notice> : null}

        <div className="pt-2">
          <AuthButton busy={busy} disabled={busy}>{t(label)}</AuthButton>
        </div>

        {verifying ? (
          <>
            {otp.expiresIn > 0 ? (
              <p className="text-center text-xs text-ink-mute">
                {t("m.login_otp_valid_for", { a: Math.ceil(otp.expiresIn / 60) })}
              </p>
            ) : null}
            <MButton
              variant="text"
              className="w-full"
              disabled={busy || !canResend}
              onClick={() => void sendCode(otp.requestId)}
            >
              {canResend
                ? t("m.login_resend_otp")
                : t("m.login_resend_otp_in", { a: countdown(secondsLeft) })}
            </MButton>
          </>
        ) : null}
      </form>

      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1 text-sm text-ink-mute">
        {t("m.login_new_here")}
        <Link href="/register" className={`${buttonClass("text")} !font-bold`}>
          {t("m.login_switch_to_register")}
        </Link>
      </p>
      <p className="mt-2 text-center text-xs text-ink-mute">{t("m.login_privacy")}</p>
    </AuthScaffold>
  );
}
