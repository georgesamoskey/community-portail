"use client";

/** `SupportListScreen` et `CreateSupportTicketScreen` (app Android). */

import { useRef, useState } from "react";
import { useBff } from "@/lib/use-bff";
import { bffFetch } from "@/lib/bff-fetch";
import { useI18n } from "@/lib/i18n/context";
import { cx } from "@/lib/cx";
import {
  CardSkeletons,
  EmptyState,
  IconAdd,
  IconInbox,
} from "@/components/mobile/material";
import { isUncertain, Notice } from "@/components/mobile/mm-form";
import { TopAppBar } from "@/components/mobile/top-app-bar";

type Ticket = {
  id: string;
  category: string;
  subject: string;
  body: string;
  status: string;
  adminNote?: string | null;
  createdAt: string;
};

const CATEGORIES = ["payment", "payout", "invitation", "account", "dispute", "other"];

export default function SupportPage() {
  const { t, locale } = useI18n();
  const list = useBff<Ticket[]>("/support/tickets/me");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const detail = useBff<Ticket>(openId ? `/support/tickets/me/${openId}` : null);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const valid = subject.trim().length >= 3 && body.trim().length >= 10;
  const label = (key: string) => {
    const text = t(`m.support_cat_${key}`);
    return text.startsWith("m.") ? key : text;
  };
  const status = (key: string) => {
    const text = t(`m.support_status_${key}`);
    return text.startsWith("m.") ? key : text;
  };

  const submit = async () => {
    if (!valid || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await bffFetch("/support/tickets", {
        method: "POST",
        body: JSON.stringify({ category, subject: subject.trim(), body: body.trim() }),
      });
      setSubject("");
      setBody("");
      setCreating(false);
      await list.refresh();
    } catch (e) {
      setError(isUncertain(e) ? t("m.payment_unconfirmed") : (e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (creating) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <TopAppBar title={t("m.support_create_title")} onBack={() => { setCreating(false); void list.refresh(); }} />
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div>
            <p className="pb-2 text-sm font-medium text-ink">{t("m.support_category")}</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={cx(
                    "min-h-10 rounded-lg border px-3.5 text-sm font-medium",
                    category === c ? "border-transparent bg-brand-50 text-brand-600" : "border-[var(--outline-variant)] text-ink-soft",
                  )}
                >
                  {label(c)}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm font-medium text-ink">
            {t("m.support_subject")}
            <input className="m-input mt-1.5" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-ink">
            {t("m.support_body")}
            <textarea className="m-input mt-1.5" rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <button type="submit" disabled={busy || !valid} className="min-h-[3.25rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white disabled:opacity-40">
            {busy ? t("common.loading") : t("m.support_submit")}
          </button>
        </form>
      </div>
    );
  }

  if (openId) {
    // La liste fournit déjà le ticket pendant le chargement du détail.
    const ticket = detail.data ?? list.data?.find((x) => x.id === openId);
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <TopAppBar title={t("m.support_title")} onBack={() => setOpenId(null)} />
        {detail.error ? <Notice tone="error">{detail.error}</Notice> : null}
        {ticket ? (
          <article className="m-card space-y-2 p-4">
            <h2 className="text-base font-semibold text-ink">{ticket.subject}</h2>
            <p className="text-xs text-ink-mute">
              {label(ticket.category)} · {status(ticket.status)} · {new Date(ticket.createdAt).toLocaleDateString(locale)}
            </p>
            <p className="whitespace-pre-wrap text-sm text-ink">{ticket.body}</p>
            {ticket.adminNote ? <Notice tone="ok">{ticket.adminNote}</Notice> : null}
          </article>
        ) : (
          <CardSkeletons n={1} />
        )}
      </div>
    );
  }

  const tickets = list.data ?? [];
  return (
    <div className="mx-auto max-w-2xl space-y-2 pb-20">
      <TopAppBar title={t("m.support_title")} back="/app/profile" />
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.loading && tickets.length === 0 ? (
        <CardSkeletons />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={IconInbox}
          title={t("m.support_empty")}
          description=""
          action={
            <button type="button" onClick={() => setCreating(true)} className="min-h-12 px-4 text-sm font-semibold text-brand-500">
              {t("m.support_create_title")}
            </button>
          }
        />
      ) : (
        tickets.map((ticket) => (
          <button key={ticket.id} type="button" onClick={() => setOpenId(ticket.id)} className="m-card native-pressable w-full p-3.5 text-left">
            <span className="block text-sm font-semibold text-ink">{ticket.subject}</span>
            <span className="mt-1 block text-xs text-ink-mute">
              {label(ticket.category)} · {status(ticket.status)}
            </span>
          </button>
        ))
      )}
      <button
        type="button"
        aria-label={t("m.support_create_title")}
        onClick={() => setCreating(true)}
        className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-lift"
      >
        <IconAdd className="h-6 w-6" />
      </button>
    </div>
  );
}
