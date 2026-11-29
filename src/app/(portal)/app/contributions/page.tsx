"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { useAction } from "@/lib/use-action";
import { normalizeList } from "@/lib/portal-api";
import { countryLabel } from "@/lib/country-flag";
import { marketCurrencies } from "@/lib/mm-market";
import { useMarketCountry } from "@/lib/use-market-country";
import { Alert } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { BottomSheet } from "@/components/native-ux";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import {
  ModernContributionCard,
  type ContributionSummary,
} from "@/components/mobile/contribution-card";
import {
  CardSkeletons,
  EmptyState,
  IconAdd,
  IconInbox,
} from "@/components/mobile/material";

type Scope = "all" | "created" | "joined";
type Filters = {
  query: string;
  scope: Scope;
  status: string;
  visibility: "any" | "public" | "private";
};

const NO_FILTER: Filters = {
  query: "",
  scope: "all",
  status: "",
  visibility: "any",
};

function endOfLocalDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day, 23, 59, 59).toISOString();
}

function Chips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="pt-5">
      <p className="pb-2 text-sm font-semibold text-ink">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([id, text]) => (
          <button
            key={id || "any"}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={cx(
              "min-h-10 rounded-lg border px-3.5 text-sm font-medium",
              value === id
                ? "border-transparent bg-brand-50 text-brand-600"
                : "border-[var(--outline-variant)] text-ink-soft",
            )}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** `AllContributionsScreen` et `CreateContributionScreen` (app Android). */
export default function ContributionsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [filters, setFilters] = useState(NO_FILTER);
  const [draft, setDraft] = useState(NO_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState("100000");
  const [isPublic, setIsPublic] = useState(false);
  const [allOrNothing, setAllOrNothing] = useState(false);
  const [deadline, setDeadline] = useState("");
  const market = useMarketCountry();
  const currencies = marketCurrencies(market.country);
  const [currency, setCurrency] = useState("");
  useEffect(() => {
    setCurrency((cur) => (currencies.includes(cur) ? cur : currencies[0] ?? ""));
  }, [market.country]);

  const cagnottes = useBff<{
    created?: ContributionSummary[];
    participated?: ContributionSummary[];
  }>("/contributions/my-contributions");
  const pub = useBff<unknown>("/contributions/public?limit=50");
  const action = useAction();

  useEffect(() => {
    if (window.location.hash === "#create") setShowCreate(true);
  }, []);

  const created = cagnottes.data?.created ?? [];
  const participated = cagnottes.data?.participated ?? [];
  const myIds = new Set([...created, ...participated].map((c) => c.id));
  const publicList = useMemo(
    () =>
      normalizeList<ContributionSummary>(pub.data, [
        "items",
        "contributions",
        "data",
      ]),
    [pub.data],
  );

  // « Toutes » : les miennes puis les publiques, sans doublon.
  const source =
    filters.scope === "created"
      ? created
      : filters.scope === "joined"
        ? participated
        : [
            ...new Map(
              [...created, ...participated, ...publicList].map((c) => [c.id, c]),
            ).values(),
          ];
  const needle = filters.query.trim().toLowerCase();
  const items = source.filter(
    (c) =>
      (!filters.status || c.status?.toLowerCase() === filters.status) &&
      (filters.visibility === "any" ||
        (c.isPublic !== false) === (filters.visibility === "public")) &&
      (!needle ||
        `${c.title ?? ""} ${c.description ?? ""}`.toLowerCase().includes(needle)),
  );
  const activeFilters = (Object.keys(NO_FILTER) as Array<keyof Filters>).filter(
    (k) => filters[k] !== NO_FILTER[k],
  ).length;
  const loading = (cagnottes.loading || pub.loading) && items.length === 0;
  const error = cagnottes.error ?? pub.error;

  const closeCreate = () => {
    setShowCreate(false);
    history.replaceState(null, "", window.location.pathname);
  };

  const create = () =>
    void action.mutate<{ id?: string }>(
      "/contributions",
      {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || title.trim(),
          financialGoal: Number(goal) || undefined,
          currency: currency || currencies[0],
          country: market.country || undefined,
          isPublic,
          deadline: deadline ? endOfLocalDay(deadline) : undefined,
          settings: allOrNothing ? { allOrNothing: true } : undefined,
        }),
      },
      {
        success: t("pots.created"),
        onDone: (r) => {
          setShowCreate(false);
          void cagnottes.refresh();
          if (r?.id) router.push(`/app/contributions/${r.id}`);
        },
      },
    );

  if (showCreate) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <TopAppBar title={t("m.create_contribution")} onBack={closeCreate} />
        {action.error ? <Alert tone="rose">{action.error}</Alert> : null}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <label className="block text-sm font-semibold text-ink">
            {t("common.title")}
            <input className="m-input mt-1.5" value={title} required onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold text-ink">
            {t("common.description")}
            <textarea className="m-input mt-1.5" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <label className="block text-sm font-semibold text-ink">
              {t("pots.goal")}
              <input className="m-input mt-1.5" type="number" inputMode="numeric" min={100} value={goal} onChange={(e) => setGoal(e.target.value)} />
            </label>
            <label className="block text-sm font-semibold text-ink">
              {t("payments.currency")}
              <select className="m-input mt-1.5" value={currency || currencies[0] || ""} onChange={(e) => setCurrency(e.target.value)}>
                {currencies.map((cur) => (
                  <option key={cur} value={cur}>{cur}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-sm text-ink-mute">
            {t("common.country")} : {market.country ? countryLabel(market.country, { withDial: true }) : ""}
          </p>
          <label className="block text-sm font-semibold text-ink">
            {t("pots.deadline")}
            <input className="m-input mt-1.5" type="date" value={deadline} required={allOrNothing} onChange={(e) => setDeadline(e.target.value)} />
          </label>
          <div className="m-card divide-y divide-[var(--outline-variant)] px-4">
            <label className="flex min-h-14 items-center justify-between gap-3 text-sm text-ink">
              {t("pots.publicPot")}
              <input type="checkbox" className="h-5 w-5 accent-[#3c4a99]" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            </label>
            <label className="flex min-h-14 items-center justify-between gap-3 text-sm text-ink">
              {t("pots.allOrNothing")}
              <input type="checkbox" className="h-5 w-5 accent-[#3c4a99]" checked={allOrNothing} onChange={(e) => setAllOrNothing(e.target.checked)} />
            </label>
          </div>
          {allOrNothing ? <p className="text-sm text-ink-mute">{t("pots.allOrNothingHint")}</p> : null}
          <button
            type="submit"
            disabled={action.busy || !title.trim() || (allOrNothing && !deadline)}
            className="native-pressable min-h-[3.25rem] w-full rounded-[14px] bg-brand-500 text-sm font-semibold text-white disabled:opacity-40"
          >
            {action.busy ? t("pots.creating") : t("m.create_contribution")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar
        title={t("m.contributions_all_title")}
        back="/app"
        actions={
          <>
            <button type="button" aria-label={t("m.create_contribution")} onClick={() => setShowCreate(true)} className="inline-flex h-12 w-12 items-center justify-center">
              <IconAdd className="h-6 w-6" />
            </button>
            <button
              type="button"
              aria-label={t("m.contributions_filter_title")}
              onClick={() => {
                setDraft(filters);
                setShowFilters(true);
              }}
              className="relative inline-flex h-12 w-12 items-center justify-center"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z" />
              </svg>
              {activeFilters > 0 ? (
                <span className="absolute right-1 top-1.5 h-4 min-w-4 rounded-full bg-[var(--gold-light)] text-center text-[10px] font-bold leading-4 text-[#252f61]">
                  {activeFilters}
                </span>
              ) : null}
            </button>
          </>
        }
      />

      {action.success ? <Alert tone="teal">{action.success}</Alert> : null}
      {error ? <Alert tone="rose">{error}</Alert> : null}

      {loading ? (
        <CardSkeletons n={4} />
      ) : items.length === 0 ? (
        <EmptyState icon={IconInbox} title={t("m.empty_no_contributions_title")} description={t("m.contributions_no_match")} />
      ) : (
        items.map((c) => (
          <ModernContributionCard
            key={c.id}
            item={c}
            filled={!myIds.has(c.id)}
            cta={t(myIds.has(c.id) ? "m.contribution_cta_view" : "m.contribution_cta_join")}
          />
        ))
      )}

      <BottomSheet allScreens open={showFilters} onClose={() => setShowFilters(false)} title={t("m.contributions_filter_title")}>
        <input
          className="m-input"
          type="search"
          placeholder={t("m.search")}
          value={draft.query}
          onChange={(e) => setDraft({ ...draft, query: e.target.value })}
        />
        <Chips
          label={t("m.contributions_filter_section_show")}
          value={draft.scope}
          onChange={(scope) => setDraft({ ...draft, scope })}
          options={[
            ["all", t("m.contributions_filter_all")],
            ["created", t("m.contributions_filter_created")],
            ["joined", t("m.contributions_filter_joined")],
          ]}
        />
        <Chips
          label={t("m.contributions_filter_section_status")}
          value={draft.status}
          onChange={(status) => setDraft({ ...draft, status })}
          options={[
            ["", t("m.contributions_filter_any_status")],
            ["active", t("m.status_active")],
            ["closed", t("m.status_closed")],
            ["draft", t("m.status_draft")],
            ["archived", t("m.status_archived")],
          ]}
        />
        <Chips
          label={t("m.contributions_filter_section_visibility")}
          value={draft.visibility}
          onChange={(visibility) => setDraft({ ...draft, visibility })}
          options={[
            ["any", t("m.contributions_filter_all")],
            ["public", t("m.contribution_public")],
            ["private", t("m.contribution_private")],
          ]}
        />
        <div className="flex items-center gap-2 py-4">
          <button type="button" className="min-h-12 px-3 text-sm font-semibold text-brand-500" onClick={() => setDraft(NO_FILTER)}>
            {t("m.contributions_filter_reset")}
          </button>
          <button
            type="button"
            className="min-h-[3.125rem] flex-1 rounded-[14px] bg-brand-500 text-sm font-semibold text-white"
            onClick={() => {
              setFilters(draft);
              setShowFilters(false);
            }}
          >
            {t("m.search")}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
