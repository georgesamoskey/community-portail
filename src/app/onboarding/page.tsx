"use client";

/** `OnboardingScreen` (app Android) : trois pages avant la connexion. */

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { markFullscreenOnboardingSeen } from "@/lib/retention";
import { cx } from "@/lib/cx";
import { BrandLogo } from "@/components/mobile/auth";
import { MButton } from "@/components/mobile/form";

/** Icônes Material : Diversity3, VolunteerActivism, Groups. */
const ICONS = [
  "M12 12.75c1.63 0 3.07.39 4.24.9 1.08.48 1.76 1.56 1.76 2.73V18H6v-1.61c0-1.18.68-2.26 1.76-2.73 1.17-.52 2.61-.91 4.24-.91zM4 13c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm1.13 1.1A7 7 0 0 0 4 14c-.99 0-1.93.21-2.78.58A2.01 2.01 0 0 0 0 16.43V18h4.5v-1.61c0-.83.23-1.61.63-2.29zM20 13c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm4 3.43c0-.81-.48-1.53-1.22-1.85A7 7 0 0 0 20 14c-.39 0-.76.04-1.13.1.4.68.63 1.46.63 2.29V18H24v-1.57zM12 6c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3z",
  "M1 11h4v11H1V11zm19.5 5H13l-2.09-.73.33-.94L13 15h2.82c.65 0 1.18-.53 1.18-1.18 0-.49-.31-.93-.77-1.11L8.97 10H7v9.02L14 21l8.01-3c-.01-1.1-.9-2-2.01-2zM20 8.5C20 6 16 2 16 2s-4 4-4 6.5a4 4 0 0 0 8 0z",
  "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
] as const;

export default function OnboardingPage() {
  const { t } = useI18n();
  const router = useRouter();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const last = index === ICONS.length - 1;

  const finish = (to: "/login" | "/register") => {
    markFullscreenOnboardingSeen();
    // La présentation ne reste pas dans l'historique ; l'inscription a son
    // propre retour vers la connexion.
    router.replace(to);
  };

  const next = () => {
    const el = track.current;
    el?.scrollTo({ left: el.clientWidth * (index + 1), behavior: "smooth" });
  };

  return (
    <main className="auth-halo flex min-h-dvh flex-col pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex min-h-14 w-full max-w-md items-center justify-between pl-6 pr-2">
        <BrandLogo />
        {!last ? (
          <MButton variant="text" className="!text-ink-mute" onClick={() => finish("/login")}>
            {t("m.onboarding_skip")}
          </MButton>
        ) : null}
      </div>

      <div
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="mx-auto flex w-full max-w-md flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      >
        {ICONS.map((path, i) => (
          <section
            key={path}
            aria-hidden={i !== index}
            className="flex w-full shrink-0 snap-center flex-col items-center px-8 pt-8 text-center"
          >
            <div className="mobile-trust-gradient flex h-[180px] w-[180px] items-center justify-center rounded-full">
              <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-white/20 text-white">
                <svg className="h-16 w-16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d={path} />
                </svg>
              </div>
            </div>
            <h1 className="mt-10 text-2xl font-bold text-ink">{t(`m.onboarding_title_${i + 1}`)}</h1>
            <p className="mt-4 text-base text-ink-mute">{t(`m.onboarding_subtitle_${i + 1}`)}</p>
          </section>
        ))}
      </div>

      <p role="status" className="flex justify-center gap-2 py-4">
        <span className="sr-only">{t("m.onboarding_page_of", { a: index + 1, b: ICONS.length })}</span>
        {ICONS.map((path, i) => (
          <span key={path} aria-hidden className={cx("h-2 rounded-full transition-all", i === index ? "w-6 bg-brand-500" : "w-2 bg-ink-faint")} />
        ))}
      </p>

      <div className="mx-auto w-full max-w-md px-6 py-2">
        <button
          type="button"
          onClick={() => (last ? finish("/register") : next())}
          className="native-pressable flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 text-base font-semibold text-white"
        >
          {t(last ? "m.login_switch_to_register" : "m.onboarding_next")}
          <span aria-hidden>→</span>
        </button>
        {/* Hauteur réservée : rien ne saute à la dernière page. */}
        <div className="flex min-h-12 justify-center">
          {last ? (
            <MButton variant="text" onClick={() => finish("/login")}>
              {t("m.login_switch_to_login")}
            </MButton>
          ) : null}
        </div>
      </div>
    </main>
  );
}
