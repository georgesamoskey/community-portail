"use client";

import { cx } from "@/lib/cx";
import { useLogout } from "@/lib/offline/use-logout";

type Props = {
  className?: string;
  label?: string;
};

export function SignOutButton({
  className,
  label = "Sortir",
}: Props) {
  const { logout, busy } = useLogout();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void logout()}
      className={cx(
        "inline-flex items-center justify-center rounded-xl border border-ink/[0.1] bg-surface px-3 py-2 text-xs font-semibold text-ink-soft transition hover:border-brand-300 hover:text-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
        className,
      )}
    >
      {label}
    </button>
  );
}
