"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { normalizeList } from "@/lib/portal-api";
import { LocalDataHint } from "@/components/offline-ui";
import {
  CardSkeletons,
  EmptyState,
  IconAdd,
  IconGroup,
} from "@/components/mobile/material";
import { TontineRow, type TontineSummary } from "@/components/mobile/tontine";
import {
  CreateTontineForm,
  JoinTontineForm,
} from "@/components/mobile/tontine-forms";
import { TopAppBar } from "@/components/mobile/top-app-bar";

/** `TontineListScreen` (app Android), onglet principal. */
export default function TontinesPage() {
  const { t } = useI18n();
  const [screen, setScreen] = useState<"list" | "create" | "join">("list");
  const { data, loading, error, refresh, fromCache } =
    useBff<unknown>("/tontines/mine");
  const items = normalizeList<TontineSummary>(data, ["items", "tontines", "data"]);

  useEffect(() => {
    if (window.location.hash === "#create") setScreen("create");
    if (window.location.hash === "#join") setScreen("join");
  }, []);

  const close = () => {
    setScreen("list");
    window.history.replaceState(null, "", window.location.pathname);
    void refresh();
  };

  if (screen === "create") return <CreateTontineForm onClose={close} />;
  if (screen === "join") return <JoinTontineForm onClose={close} />;

  const joinButton = (
    <button
      type="button"
      onClick={() => setScreen("join")}
      className="min-h-12 w-full rounded-full border border-[var(--outline-variant)] text-sm font-semibold text-brand-500"
    >
      {t("m.tontine_list_join_cta")}
    </button>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-20">
      <TopAppBar
        tab
        title={t("m.home_tontines_entry")}
        actions={
          <button
            type="button"
            aria-label={t("m.tontine_join_code_title")}
            onClick={() => setScreen("join")}
            className="inline-flex h-12 w-12 items-center justify-center"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8v2zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z" />
            </svg>
          </button>
        }
      />
      <LocalDataHint show={fromCache} />
      {loading && items.length === 0 ? (
        <CardSkeletons />
      ) : items.length === 0 ? (
        <>
          <EmptyState
            icon={IconGroup}
            title={t("m.tontines_empty_state_title")}
            description={error ?? t("m.tontines_empty_state_desc")}
            action={
              <button
                type="button"
                className="min-h-12 px-4 text-sm font-semibold text-brand-500"
                onClick={() => (error ? void refresh() : setScreen("create"))}
              >
                {t(error ? "m.action_retry" : "m.tontines_create_new")}
              </button>
            }
          />
          {joinButton}
        </>
      ) : (
        <>
          {items.map((item) => (
            <TontineRow key={item.id} item={item} />
          ))}
          {joinButton}
        </>
      )}
      <button
        type="button"
        onClick={() => setScreen("create")}
        className="native-pressable fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-40 flex min-h-14 items-center gap-2 rounded-2xl bg-brand-500 px-5 text-sm font-semibold text-white shadow-lift md:bottom-8"
      >
        <IconAdd className="h-6 w-6" />
        {t("m.tontines_create_new")}
      </button>
    </div>
  );
}
