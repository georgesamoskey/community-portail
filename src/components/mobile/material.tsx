/** Briques reprises des composants Compose de l'app Android. */

"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n/context";

function icon(d: string) {
  return function MaterialIcon({ className = "h-5 w-5" }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d={d} />
      </svg>
    );
  };
}

export const IconAdd = icon("M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z");
export const IconPayments = icon(
  "M19 14V6c0-1.1-.9-2-2-2H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zm-9-1c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm13-6v11c0 1.1-.9 2-2 2H4v-2h17V7h2z",
);
export const IconPersonAdd = icon(
  "M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
);
export const IconBell = icon(
  "M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2zm-2 1H8v-6c0-2.48 1.51-4.5 4-4.5s4 2.02 4 4.5v6z",
);
export const IconChevron = icon("M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z");
export const IconCheckCircle = icon(
  "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z",
);
export const IconCircle = icon(
  "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z",
);
export const IconGroup = icon(
  "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
);
export const IconInbox = icon(
  "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H5V5h14v10z",
);

export function SectionHeader({ title }: { title: string }) {
  return (
    <h2 className="px-1 pb-1 pt-3 text-base font-medium text-ink">{title}</h2>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: (props: { className?: string }) => ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-8 py-10 text-center">
      <Icon className="h-14 w-14 text-ink-faint" />
      <p className="text-base font-semibold text-ink">{title}</p>
      <p className="text-sm text-ink-mute">{description}</p>
      {action}
    </div>
  );
}

export function CardSkeletons({ n = 3 }: { n?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="m-card h-28 animate-pulse" />
      ))}
    </div>
  );
}

const CHIP_TONE: Record<string, string> = {
  confirmed: "bg-[#27ae60]/15 text-[#1c7a43] dark:text-[#6fd99b]",
  active: "bg-[#27ae60]/15 text-[#1c7a43] dark:text-[#6fd99b]",
  pending: "bg-[#d4a017]/15 text-[#8a6910] dark:text-[#f0c040]",
  draft: "bg-[#d4a017]/15 text-[#8a6910] dark:text-[#f0c040]",
  rejected: "bg-[#e07a1b]/15 text-[#a4560d] dark:text-[#f5a255]",
  closed: "bg-[#c0392b]/15 text-[#a32d21] dark:text-[#ff9d9a]",
  refund_pending: "bg-brand-50 text-brand-700",
  refunded: "bg-[#0e9aa7]/15 text-mint-700",
};

const CHIP_LABEL: Record<string, string> = {
  active: "m.status_active",
  closed: "m.status_closed",
  draft: "m.status_draft",
  archived: "m.status_archived",
  confirmed: "m.cotisation_status_confirmed",
  pending: "m.cotisation_status_pending",
  rejected: "m.cotisation_status_rejected",
  cancelled: "m.cotisation_status_cancelled",
  refund_pending: "m.cotisation_status_refund_pending",
  refunded: "m.cotisation_status_refunded",
};

/** Statut traduit d'une cagnotte ou d'une cotisation (`StatusChip`). */
export function StatusChip({ status }: { status: string }) {
  const { t } = useI18n();
  const key = status.toLowerCase();
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${CHIP_TONE[key] ?? "bg-[var(--surface-variant)] text-ink-soft"}`}
    >
      {CHIP_LABEL[key] ? t(CHIP_LABEL[key]) : status}
    </span>
  );
}
