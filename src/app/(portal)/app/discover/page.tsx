"use client";

/** `DiscoverScreen` (app Android). */

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { normalizeList } from "@/lib/portal-api";
import { trackRecoEvent, type RecoTargetType } from "@/lib/reco-track";
import { bffFetch } from "@/lib/bff-fetch";
import { africaNativeShare } from "@/lib/africa-share";
import { pushToast } from "@/components/native-ux";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons, SectionHeader } from "@/components/mobile/material";
import { MButton } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

type Row = {
  id?: string;
  userId?: string;
  title?: string;
  name?: string;
  fullName?: string;
  displayLabel?: string;
  country?: string;
  category?: string;
  description?: string;
  reason?: string;
  score?: number;
  algorithm?: string;
};

const list = (data: unknown) =>
  normalizeList<Row>(data, [
    "items",
    "recommendations",
    "contributions",
    "tontines",
    "invitees",
    "data",
  ]);

function Card({
  title,
  subtitle,
  href,
  onOpen,
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  onOpen?: () => void;
  children?: React.ReactNode;
}) {
  const text = (
    <>
      <span className="block text-sm font-semibold text-ink">{title}</span>
      {subtitle ? <span className="block text-xs text-ink-mute">{subtitle}</span> : null}
    </>
  );
  return (
    <li className="m-card overflow-hidden">
      {href ? (
        <Link href={href} onClick={onOpen} className="native-pressable block p-3">
          {text}
        </Link>
      ) : (
        <div className="p-3">{text}</div>
      )}
      {children ? <div className="flex gap-1 px-1 pb-1">{children}</div> : null}
    </li>
  );
}

export default function DiscoverPage() {
  const { t } = useI18n();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const publicPots = useBff<unknown>("/contributions/public?limit=24");
  const feed = useBff<unknown>("/contributions/feed?limit=20");
  const pots = useBff<unknown>("/recommendations/contributions?limit=12");
  const tontines = useBff<unknown>("/recommendations/tontines?limit=12");
  const invitees = useBff<unknown>("/recommendations/invitees?limit=8");

  const sources = [publicPots, feed, pots, tontines, invitees];
  const loading = sources.some((s) => s.loading);
  // Chaque source est tolérante : seule la panne de toutes est signalée.
  const failed = sources.every((s) => s.error) ? publicPots.error : null;

  const publicList = list(publicPots.data).filter((r) => r.id);
  const feedList = list(feed.data).filter((r) => r.id);
  const potList = list(pots.data).filter((r) => r.id && !hidden.has(r.id));
  const tontineList = list(tontines.data).filter((r) => r.id && !hidden.has(r.id));
  const inviteeList = list(invitees.data).filter((r) => r.userId && !hidden.has(r.userId));

  const track = (type: RecoTargetType, row: Row, eventType: "click" | "refuse" | "invite_sent") => {
    const id = row.userId ?? row.id!;
    void trackRecoEvent({
      targetType: type,
      targetId: id,
      eventType,
      servedScore: row.score,
      algorithm: row.algorithm ?? (type === "user" ? "adamic_adar" : undefined),
    });
    if (eventType !== "click") setHidden((prev) => new Set(prev).add(id));
  };

  const share = async (name: string) => {
    const circle = await bffFetch<{
      registerUrl?: string;
      portalUrl?: string;
      share?: { url?: string };
    }>("/referral/me/cercle").catch(() => null);
    const url =
      circle?.registerUrl ||
      circle?.share?.url ||
      circle?.portalUrl ||
      `${window.location.origin}/app/contributions`;
    const result = await africaNativeShare({
      text: name ? t("m.home_invitee_share_named", { a: name }) : t("m.home_invitee_share_generic"),
      url,
    });
    if (result === "copied") pushToast(t("viral.copied"), "ok");
  };

  const refuseButton = (type: RecoTargetType, row: Row) => (
    <MButton variant="text" onClick={() => track(type, row, "refuse")}>
      {t("m.discover_refuse")}
    </MButton>
  );

  const section = (title: string, children: React.ReactNode[]) =>
    children.length > 0 ? (
      <section>
        <SectionHeader title={title} />
        <ul className="space-y-2">{children}</ul>
      </section>
    ) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-1">
      <TopAppBar title={t("m.discover_title")} back="/app/profile" />

      {loading ? <CardSkeletons /> : null}
      {failed ? <Notice tone="error">{failed}</Notice> : null}

      {section(
        t("m.discover_public"),
        publicList.map((r) => (
          <Card key={r.id} title={r.title ?? r.name ?? r.id!} subtitle={r.country} href={`/app/contributions/${r.id}`} />
        )),
      )}
      {section(
        t("m.parity_d_discover_feed"),
        feedList.map((r) => (
          <Card key={r.id} title={r.title ?? r.name ?? r.id!} subtitle={r.country ?? r.category ?? r.description} href={`/app/contributions/${r.id}`} />
        )),
      )}
      {section(
        t("m.discover_pots"),
        potList.map((r) => (
          <Card key={r.id} title={r.title ?? r.id!} subtitle={r.reason ?? r.description} href={`/app/contributions/${r.id}`} onOpen={() => track("contribution", r, "click")}>
            {refuseButton("contribution", r)}
          </Card>
        )),
      )}
      {section(
        t("m.discover_tontines"),
        tontineList.map((r) => (
          <Card key={r.id} title={r.title ?? r.name ?? r.id!} subtitle={r.reason ?? r.description} href={`/app/tontines/${r.id}`} onOpen={() => track("tontine", r, "click")}>
            {refuseButton("tontine", r)}
          </Card>
        )),
      )}
      {section(
        t("m.discover_invitees"),
        inviteeList.map((r) => {
          const name = r.fullName ?? r.displayLabel ?? "";
          return (
            <Card key={r.userId} title={name || t("common.member")} subtitle={r.reason}>
              <MButton variant="text" onClick={() => track("user", r, "invite_sent")}>
                {t("m.discover_mark_invited")}
              </MButton>
              {refuseButton("user", r)}
              <MButton variant="text" onClick={() => void share(name)}>
                {t("m.referral_share")}
              </MButton>
            </Card>
          );
        }),
      )}
    </div>
  );
}
