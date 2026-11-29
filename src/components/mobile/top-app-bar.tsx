"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/context";

/**
 * `TopAppBar` des écrans empilés de l'app Android : barre indigo avec retour.
 * Tant qu'elle est affichée, la barre d'onglets est masquée sur mobile.
 */
export function TopAppBar({
  title,
  back,
  onBack,
  actions,
  tab,
}: {
  title: string;
  back?: string;
  onBack?: () => void;
  actions?: ReactNode;
  /** Écran d'un onglet : pas de retour, la barre d'onglets reste. */
  tab?: boolean;
}) {
  const { t } = useI18n();
  useEffect(() => {
    if (tab) return;
    document.documentElement.setAttribute("data-pushed", "");
    return () => document.documentElement.removeAttribute("data-pushed");
  }, [tab]);

  const arrow = (
    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
    </svg>
  );

  return (
    <header className="sticky top-0 z-30 -mx-4 -mt-6 flex h-16 items-center gap-1 bg-[#3c4a99] px-1 text-white sm:-mx-6 md:static md:mx-0 md:mt-0 md:rounded-2xl">
      {tab ? (
        <span className="w-3" />
      ) : onBack ? (
        <button type="button" onClick={onBack} aria-label={t("common.back")} className="inline-flex h-12 w-12 items-center justify-center">
          {arrow}
        </button>
      ) : (
        <Link href={back ?? "/app"} aria-label={t("common.back")} className="inline-flex h-12 w-12 items-center justify-center">
          {arrow}
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
      {actions}
    </header>
  );
}
