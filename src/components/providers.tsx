"use client";

import { SessionProvider } from "next-auth/react";
import { I18nProvider } from "@/lib/i18n/context";
import { OfflineProvider } from "@/lib/offline/context";
import { AccountGuard } from "@/components/account-guard";
import { PwaRegister } from "@/components/pwa-register";
import { SessionExpiryGuard } from "@/components/session-expiry-guard";
import { SessionLockGate } from "@/components/security-gates";
import { NativePlusBundle } from "@/components/native-plus";
import {
  EdgeSwipeBack,
  SwUpdateToast,
  PinLockGate,
} from "@/components/native-pro";
import type { CountryCode, Locale } from "@/lib/i18n/config";

export function Providers({
  children,
  locale,
  country,
}: {
  children: React.ReactNode;
  locale?: Locale;
  country?: CountryCode;
}) {
  return (
    <SessionProvider>
      <I18nProvider initialLocale={locale} initialCountry={country}>
        <AccountGuard>
          <OfflineProvider>
            <PwaRegister />
            <SessionExpiryGuard />
            <NativePlusBundle />
            <EdgeSwipeBack />
            <SwUpdateToast />
            <SessionLockGate>
              <PinLockGate>
                {children}
              </PinLockGate>
            </SessionLockGate>
          </OfflineProvider>
        </AccountGuard>
      </I18nProvider>
    </SessionProvider>
  );
}
