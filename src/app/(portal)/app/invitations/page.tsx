"use client";

/** `InvitationsScreen` (app Android). */

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { bffFetch } from "@/lib/bff-fetch";
import { useBff } from "@/lib/use-bff";
import { useAction } from "@/lib/use-action";
import { normalizeList } from "@/lib/portal-api";
import { cx } from "@/lib/cx";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import {
  CardSkeletons,
  EmptyState,
  IconInbox,
} from "@/components/mobile/material";
import { MButton, buttonClass } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

type Invitation = {
  id?: string;
  status?: string;
  email?: string;
  phone?: string;
  contributionId?: string;
  contribution?: { id?: string; title?: string };
  invitationCode?: string;
  token?: string;
  message?: string;
};

type Tab = "received" | "sent";

const STATUSES = ["pending", "accepted", "cancelled", "expired"];

export default function InvitationsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("received");
  const received = useBff<unknown>("/invitations/my-invitations");
  const sent = useBff<unknown>("/invitations/my-sent");
  const action = useAction();
  const [acting, setActing] = useState<string | null>(null);

  const active = tab === "received" ? received : sent;
  const items = normalizeList<Invitation>(active.data, [
    "items",
    "invitations",
    "data",
  ]);
  const m = (key: string) => t(`m.parity_a_invitations_${key}`);

  const accept = (inv: Invitation, key: string) => {
    const code = inv.invitationCode ?? inv.token;
    if (!code) return;
    setActing(key);
    void action.run(
      async () => {
        const me = await bffFetch<{ id?: string }>("/users/me");
        if (!me?.id) throw new Error(t("invite.needAuth"));
        await bffFetch(`/invitations/accept/${encodeURIComponent(code)}`, {
          method: "POST",
          body: JSON.stringify({ userId: me.id }),
        });
      },
      { success: t("invitations.accepted"), onDone: () => void received.refresh() },
    );
  };

  const manage = (id: string, verb: "resend" | "cancel") =>
    void action.mutate(
      `/invitations/${id}/${verb}`,
      { method: "POST" },
      {
        success: t(verb === "resend" ? "invitations.resent" : "invitations.cancelled"),
        onDone: () => void sent.refresh(),
      },
    );

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar title={m("title")} back="/app/profile" />

      <div role="tablist" className="-mx-4 grid grid-cols-2 border-b border-[var(--outline-variant)] bg-surface sm:-mx-6 md:mx-0">
        {(["received", "sent"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              action.clear();
            }}
            className={cx(
              "min-h-12 border-b-[3px] text-sm font-semibold",
              tab === id ? "border-brand-500 text-brand-600" : "border-transparent text-ink-mute",
            )}
          >
            {m(`tab_${id}`)}
          </button>
        ))}
      </div>

      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="ok">{action.success}</Notice> : null}
      {active.loading ? <CardSkeletons /> : null}
      {active.error ? <Notice tone="error">{active.error}</Notice> : null}

      {!active.loading && !active.error && items.length === 0 ? (
        <EmptyState
          icon={IconInbox}
          title={m("empty")}
          description={m(`empty_${tab}_hint`)}
          action={
            <MButton variant="text" onClick={() => void active.refresh()}>
              {t("common.refresh")}
            </MButton>
          }
        />
      ) : null}

      <ul className="space-y-3">
        {items.map((inv, i) => {
          const key = inv.id ?? String(i);
          const status = (inv.status ?? "pending").toLowerCase();
          const pending = status === "pending";
          const potId = inv.contributionId ?? inv.contribution?.id;
          const code = inv.invitationCode ?? inv.token;
          return (
            <li key={key} className="m-card space-y-2 p-4">
              <p className="text-base font-semibold text-ink">
                {inv.contribution?.title ?? inv.email ?? inv.phone ?? t("m.invitation_default_label")}
              </p>
              {inv.message ? <p className="text-sm text-ink-mute">{inv.message}</p> : null}
              <p className="text-xs font-medium text-brand-600">
                {STATUSES.includes(status) ? m(`status_${status}`) : inv.status}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                {tab === "received" && pending && code ? (
                  <MButton disabled={action.busy} onClick={() => accept(inv, key)}>
                    {m(action.busy && acting === key ? "accepting" : "accept")}
                  </MButton>
                ) : null}
                {tab === "sent" && pending && inv.id ? (
                  <>
                    <MButton variant="text" disabled={action.busy} onClick={() => manage(inv.id!, "resend")}>
                      {m("resend")}
                    </MButton>
                    <MButton variant="danger" disabled={action.busy} onClick={() => manage(inv.id!, "cancel")}>
                      {m("cancel")}
                    </MButton>
                  </>
                ) : null}
                {potId ? (
                  <Link href={`/app/contributions/${potId}`} className={buttonClass("text")}>
                    {m("open_pot")}
                  </Link>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
