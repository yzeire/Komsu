"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  MessageCircle,
  Package,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { updateModerationReportAction } from "@/app/actions/moderation-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  REPORT_REASON_LABELS,
  REPORT_STATUS_BADGES,
} from "@/lib/constants/status-badges";
import type {
  ModerationQueueSummary,
  ModerationReportView,
} from "@/lib/moderation/report-service";
import type { ReportStatusValue } from "@/lib/validations/enums";

type FilterTab = "ALL" | ReportStatusValue;

const FILTER_TABS: ReadonlyArray<{ key: FilterTab; label: string }> = [
  { key: "ALL", label: "Tümü" },
  { key: "OPEN", label: "Açık" },
  { key: "IN_REVIEW", label: "İnceleniyor" },
  { key: "RESOLVED", label: "Çözümlendi" },
  { key: "DISMISSED", label: "Kapatıldı" },
];

export interface ModerationDashboardProps {
  initialReports: ModerationReportView[];
  initialSummary: ModerationQueueSummary;
}

export function ModerationDashboard({
  initialReports,
  initialSummary,
}: ModerationDashboardProps) {
  const router = useRouter();
  const [reports, setReports] = useState<ModerationReportView[]>(initialReports);
  const [summary, setSummary] = useState<ModerationQueueSummary>(initialSummary);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("ALL");
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [archiveById, setArchiveById] = useState<Record<string, boolean>>({});
  const [feedbackById, setFeedbackById] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const [isPending, startTransition] = useTransition();

  const visibleReports =
    activeFilter === "ALL"
      ? reports
      : reports.filter((rep) => rep.status === activeFilter);

  const handleUpdateStatus = (
    report: ModerationReportView,
    nextStatus: ReportStatusValue,
  ) => {
    const resolutionNote = notesById[report.id]?.trim() || undefined;
    const archiveReportedItem =
      nextStatus === "RESOLVED" && Boolean(archiveById[report.id]);

    startTransition(async () => {
      const result = await updateModerationReportAction({
        reportId: report.id,
        status: nextStatus,
        resolutionNote,
        archiveReportedItem,
      });

      if (!result.ok || !result.report) {
        setFeedbackById((prev) => ({
          ...prev,
          [report.id]: { ok: false, text: result.message },
        }));
        return;
      }

      const updated = result.report;
      setReports((prev) => {
        const next = prev.map((r) => (r.id === updated.id ? updated : r));
        const nextSummary: ModerationQueueSummary = {
          total: next.length,
          open: next.filter((r) => r.status === "OPEN").length,
          inReview: next.filter((r) => r.status === "IN_REVIEW").length,
          resolved: next.filter((r) => r.status === "RESOLVED").length,
          dismissed: next.filter((r) => r.status === "DISMISSED").length,
        };
        setSummary(nextSummary);
        return next;
      });

      setFeedbackById((prev) => ({
        ...prev,
        [report.id]: { ok: true, text: result.message },
      }));
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {/* Özet Kartları */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-status-warning-fg">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Açık Bildirim</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-foreground">
            {summary.open}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-status-info-fg">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>İnceleniyor</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-foreground">
            {summary.inReview}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-status-success-fg">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Çözümlendi</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-foreground">
            {summary.resolved}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <XCircle className="h-4 w-4" aria-hidden="true" />
            <span>Kapatıldı</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-foreground">
            {summary.dismissed}
          </p>
        </Card>
      </div>

      {/* Durum Filtre Sekmeleri */}
      <div
        role="tablist"
        aria-label="Rapor durumu filtreleri"
        className="flex flex-wrap gap-2"
      >
        {FILTER_TABS.map((tab) => {
          const isActive = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveFilter(tab.key)}
              className={`min-h-11 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-foreground hover:bg-surface-muted"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Rapor Listesi */}
      {visibleReports.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Bu kategoride bekleyen bildirim yok"
          description="Mahalle topluluğumuz güvende görünüyor. Yeni güvenlik bildirimleri geldiğinde bu kuyrukta listelenecektir."
        />
      ) : (
        <div className="space-y-4">
          {visibleReports.map((report) => {
            const feedback = feedbackById[report.id];
            const statusMeta = REPORT_STATUS_BADGES[report.status];
            const canArchiveItem =
              Boolean(report.reportedItemId) &&
              report.reportedItemStatus !== "ARCHIVED";

            return (
              <Card key={report.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-status-danger-bg px-2.5 py-1 text-xs font-semibold text-status-danger-fg">
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{REPORT_REASON_LABELS[report.reason]}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        {report.targetType === "ITEM" ? (
                          <Package className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : report.targetType === "MESSAGE" ? (
                          <MessageCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {report.targetType === "ITEM"
                            ? "İlan Bildirimi"
                            : report.targetType === "MESSAGE"
                              ? "Mesaj Bildirimi"
                              : report.targetType === "BORROW_REQUEST"
                                ? "Paylaşım Talebi"
                                : "Kullanıcı Bildirimi"}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        Bildiren:{" "}
                        <strong className="text-foreground">
                          <SafeUserText
                            text={report.reporterDisplayName}
                            allowNewlines={false}
                            maxLength={60}
                          />
                        </strong>
                      </span>

                      {report.reportedUserDisplayName ? (
                        <span>
                          Hedef Komşu:{" "}
                          <Link
                            href={`/komsu/${report.reportedUserId}`}
                            className="font-semibold text-primary underline-offset-2 hover:underline"
                          >
                            <SafeUserText
                              text={report.reportedUserDisplayName}
                              allowNewlines={false}
                              maxLength={60}
                            />
                          </Link>
                        </span>
                      ) : null}

                      {report.reportedItemId && report.reportedItemTitle ? (
                        <Link
                          href={`/ilan/${report.reportedItemId}`}
                          className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline"
                        >
                          <SafeUserText
                            text={report.reportedItemTitle}
                            allowNewlines={false}
                            maxLength={80}
                          />
                          <ExternalLink
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  <StatusBadge meta={statusMeta} />
                </div>

                <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5 text-sm text-foreground">
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">
                    Bildirim Açıklaması
                  </p>
                  <SafeUserText
                    as="p"
                    text={report.details}
                    maxLength={1500}
                    className="leading-relaxed"
                  />
                  {report.reportedMessageExcerpt ? (
                    <div className="mt-3 rounded-lg border border-border bg-surface p-2.5 text-xs">
                      <p className="font-semibold text-muted-foreground">
                        İlgili Mesaj Özeti:
                      </p>
                      <SafeUserText
                        as="p"
                        text={report.reportedMessageExcerpt}
                        maxLength={200}
                        className="mt-1 text-foreground"
                      />
                    </div>
                  ) : null}
                </div>

                {report.resolutionNote ? (
                  <div className="rounded-xl border border-status-success-border bg-status-success-bg/50 p-3 text-xs text-foreground">
                    <span className="font-semibold">
                      Moderasyon Notu
                      {report.resolvedByDisplayName
                        ? ` (${report.resolvedByDisplayName})`
                        : ""}
                      :{" "}
                    </span>
                    <SafeUserText
                      text={report.resolutionNote}
                      maxLength={1000}
                    />
                  </div>
                ) : null}

                {/* Moderasyon Karar Alanı */}
                <div className="space-y-3 border-t border-border pt-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`mod-note-${report.id}`}
                      className="text-xs font-semibold text-foreground"
                    >
                      Moderasyon Karar / Çözüm Notu
                    </label>
                    <input
                      id={`mod-note-${report.id}`}
                      type="text"
                      maxLength={1000}
                      value={notesById[report.id] ?? report.resolutionNote ?? ""}
                      onChange={(e) =>
                        setNotesById((prev) => ({
                          ...prev,
                          [report.id]: e.target.value,
                        }))
                      }
                      placeholder="Örn: İlan topluluk kurallarına aykırı bulunduğu için arşivlendi."
                      className="min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    />
                  </div>

                  {canArchiveItem ? (
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                      <input
                        type="checkbox"
                        checked={Boolean(archiveById[report.id])}
                        onChange={(e) =>
                          setArchiveById((prev) => ({
                            ...prev,
                            [report.id]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      <Archive
                        className="h-3.5 w-3.5 text-status-danger-fg"
                        aria-hidden="true"
                      />
                      <span>
                        Çözümlerken şikayet edilen ilanı yayından kaldır
                        (Arşivle)
                      </span>
                    </label>
                  ) : null}

                  {feedback ? (
                    <p
                      role={feedback.ok ? "status" : "alert"}
                      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                        feedback.ok
                          ? "border-status-success-border bg-status-success-bg text-status-success-fg"
                          : "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
                      }`}
                    >
                      {feedback.text}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPending || report.status === "IN_REVIEW"}
                      onClick={() => handleUpdateStatus(report, "IN_REVIEW")}
                    >
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      <span>İncelemeye Al</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleUpdateStatus(report, "RESOLVED")}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Çözümlendi Olarak İşaretle</span>
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleUpdateStatus(report, "DISMISSED")}
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>İhlal Yok (Kapat)</span>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
