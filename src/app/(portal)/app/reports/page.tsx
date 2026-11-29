"use client";

/** `ReportsScreen` (app Android). */

import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { useBff } from "@/lib/use-bff";
import { useAction } from "@/lib/use-action";
import { bffApi } from "@/lib/bff";
import { normalizeList } from "@/lib/portal-api";
import { fileNameFrom } from "@/lib/file-name";
import { nativeShare } from "@/lib/native";
import { formatDateTime } from "@/lib/ui";
import { cx } from "@/lib/cx";
import { BottomSheet } from "@/components/native-ux";
import { TopAppBar } from "@/components/mobile/top-app-bar";
import { CardSkeletons } from "@/components/mobile/material";
import { MButton, MField, buttonClass } from "@/components/mobile/form";
import { Notice } from "@/components/mobile/mm-form";

type ReportRow = {
  id?: string;
  type?: string;
  format?: string;
  status?: string;
  createdAt?: string;
};

type MyStatistics = {
  totalContributions?: number;
  createdContributions?: number;
  participatedContributions?: number;
  totalCotisations?: number;
  totalAmount?: number;
  averageAmount?: number;
  monthlyTrend?: { month?: string; total?: number }[];
};

const TYPES = ["cotisation", "contribution", "user", "financial"] as const;
const FORMATS = [
  ["pdf", "PDF", "pdf"],
  ["csv", "CSV", "csv"],
  ["excel", "Excel", "xlsx"],
] as const;

function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-1.5">
      <p className="text-xs font-medium text-ink-mute">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={cx(
              "min-h-9 rounded-lg border px-3.5 text-sm font-medium",
              value === id
                ? "border-brand-500 bg-brand-50 text-brand-700"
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

export default function ReportsPage() {
  const { t } = useI18n();
  const list = useBff<unknown>("/reports?page=1&limit=30");
  const stats = useBff<MyStatistics>("/reports/statistics/my");
  const action = useAction();
  const [type, setType] = useState<(typeof TYPES)[number]>("cotisation");
  const [format, setFormat] = useState<"pdf" | "csv" | "excel">("pdf");
  const [potId, setPotId] = useState("");
  const [downloaded, setDownloaded] = useState<File | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const items = normalizeList<ReportRow>(list.data, ["items", "reports", "data"]);

  const generate = () =>
    void action.mutate(
      "/reports/generate",
      {
        method: "POST",
        body: JSON.stringify({
          type,
          format,
          contributionId: potId.trim() || undefined,
        }),
      },
      { success: t("reports.requested"), onDone: () => void list.refresh() },
    );

  const fetchFile = (path: string, fallback: string, init?: RequestInit) =>
    void action.run(async () => {
      const res = await fetch(bffApi(path), { ...init, credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const name = fileNameFrom(res.headers.get("Content-Disposition"), fallback);
      setDownloaded(new File([blob], name, { type: blob.type }));
    });

  const extension = (value?: string) =>
    FORMATS.find(([id]) => id === value?.toLowerCase())?.[2] ?? "bin";

  const exportPot = () => {
    const id = potId.trim();
    if (!id) {
      void action.run(async () => {
        throw new Error(t("reports.needId"));
      });
      return;
    }
    fetchFile(
      `/reports/export/contribution/${encodeURIComponent(id)}`,
      `export-${id.slice(0, 8)}.${extension(format)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format }),
      },
    );
  };

  const open = (file: File) => {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Safari lit l'adresse après le clic.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setDownloaded(null);
  };

  const share = (file: File) => {
    void nativeShare({ title: file.name, files: [file] });
    setDownloaded(null);
  };

  const remove = (id: string) => {
    setDeleting(null);
    void action.mutate(
      `/reports/${id}`,
      { method: "DELETE" },
      { success: t("reports.deleted"), onDone: () => void list.refresh() },
    );
  };

  const s = stats.data;
  const max = Math.max(0, ...(s?.monthlyTrend ?? []).map((p) => Number(p.total) || 0));
  const number = (value?: number) => Math.round(Number(value) || 0).toLocaleString();

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <TopAppBar
        title={t("m.reports_title")}
        back="/app/profile"
        actions={
          <button type="button" aria-label={t("common.refresh")} onClick={() => void list.refresh()} className="inline-flex h-12 w-12 items-center justify-center text-xl">
            ↻
          </button>
        }
      />

      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success && action.success !== "OK" ? <Notice tone="ok">{action.success}</Notice> : null}

      <section className="m-card space-y-3 p-4">
        <h2 className="text-sm font-semibold text-ink">{t("m.parity_d_reports_generate_title")}</h2>
        <Chips label={t("m.parity_d_reports_type")} options={TYPES.map((id) => [id, id] as const)} value={type} onChange={setType} />
        <Chips label={t("m.parity_d_reports_format")} options={FORMATS.map(([id, text]) => [id, text] as const)} value={format} onChange={setFormat} />
        <MField label={t("m.parity_d_reports_pot_id")}>
          <input className="m-input" autoComplete="off" value={potId} onChange={(e) => setPotId(e.target.value)} />
        </MField>
        <MButton className="w-full" disabled={action.busy} onClick={generate}>
          {t("m.parity_d_reports_generate_btn")}
        </MButton>
        {potId.trim() ? (
          <MButton variant="outlined" className="w-full" disabled={action.busy} onClick={exportPot}>
            {t("reports.exportPot")}
          </MButton>
        ) : null}
      </section>

      {s && s.totalCotisations != null ? (
        <section className="m-card space-y-1.5 p-4 text-sm text-ink">
          <h2 className="font-semibold">{t("m.reports_my_stats_title")}</h2>
          <p>
            {t("m.reports_my_stats_contributions", {
              a: s.totalContributions ?? 0,
              b: s.createdContributions ?? 0,
              c: s.participatedContributions ?? 0,
            })}
          </p>
          <p>
            {t("m.reports_my_stats_cotisations", {
              a: s.totalCotisations,
              b: number(s.totalAmount),
              c: number(s.averageAmount),
            })}
          </p>
          {max > 0 ? (
            <>
              <p className="pt-1 text-xs font-medium text-ink-mute">{t("m.reports_my_stats_trend")}</p>
              <ul className="space-y-1">
                {s.monthlyTrend!.map((p) => (
                  <li key={p.month} className="flex items-center gap-2 text-xs">
                    <span className="w-16 shrink-0">{String(p.month ?? "").slice(0, 7)}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-brand-50">
                      <span className="block h-full rounded-full bg-brand-500" style={{ width: `${((Number(p.total) || 0) / max) * 100}%` }} />
                    </span>
                    <span className="shrink-0 tabular-nums">{number(p.total)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {list.loading ? <CardSkeletons n={2} /> : null}
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {!list.loading && !list.error && items.length === 0 ? (
        <p className="px-1 py-4 text-sm text-ink-mute">{t("m.reports_empty")}</p>
      ) : null}

      <ul className="space-y-3">
        {items.map((r, i) => (
          <li key={r.id ?? i} className="m-card p-3">
            <p className="text-sm font-semibold text-ink">
              {r.type ?? "—"} · {r.format ?? "—"}
            </p>
            <p className="text-sm text-ink-soft">{r.status}</p>
            {r.createdAt ? <p className="text-xs text-ink-mute">{formatDateTime(r.createdAt)}</p> : null}
            {r.id ? (
              <div className="flex gap-1">
                {r.status?.toLowerCase() === "completed" ? (
                  <MButton
                    variant="text"
                    disabled={action.busy}
                    onClick={() =>
                      fetchFile(
                        `/reports/${r.id}/download`,
                        `rapport-${r.id!.slice(0, 8)}.${extension(r.format)}`,
                      )
                    }
                  >
                    {t("m.reports_download")}
                  </MButton>
                ) : null}
                <MButton variant="danger" disabled={action.busy} onClick={() => setDeleting(r.id!)}>
                  {t("m.reports_delete")}
                </MButton>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <BottomSheet
        allScreens
        open={deleting != null}
        onClose={() => setDeleting(null)}
        title={t("m.reports_delete_dialog_title")}
      >
        <div className="space-y-3 p-4">
          <p className="text-sm text-ink-soft">{t("m.reports_delete_dialog_message")}</p>
          <div className="flex justify-end gap-2">
            <MButton variant="text" onClick={() => setDeleting(null)}>{t("m.cancel")}</MButton>
            <MButton variant="danger" onClick={() => deleting && remove(deleting)}>{t("m.reports_delete")}</MButton>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet
        allScreens
        open={downloaded != null}
        onClose={() => setDownloaded(null)}
        title={t("m.parity_d_reports_ready_title")}
      >
        {downloaded ? (
          <div className="space-y-3 p-4">
            <p className="break-all text-sm text-ink-soft">{downloaded.name}</p>
            <MButton className="w-full" onClick={() => open(downloaded)}>
              {t("m.parity_d_reports_open")}
            </MButton>
            {typeof navigator.canShare === "function" && navigator.canShare({ files: [downloaded] }) ? (
              <button type="button" className={`${buttonClass("outlined")} w-full`} onClick={() => share(downloaded)}>
                {t("m.parity_d_reports_share")}
              </button>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
