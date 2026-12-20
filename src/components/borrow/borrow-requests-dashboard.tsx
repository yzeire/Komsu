"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Compass, Inbox, Send } from "lucide-react";
import { BorrowRequestCard } from "@/components/borrow/borrow-request-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { BorrowRequestView } from "@/lib/borrow/borrow-service";
import { ACTIVE_BORROW_STATUSES } from "@/lib/borrow/state-machine";
import { cn } from "@/lib/utils";

type TabKey = "INCOMING" | "OUTGOING";
type FilterKey = "ALL" | "ACTIVE" | "COMPLETED" | "CLOSED";

export interface BorrowRequestsDashboardProps {
  incoming: BorrowRequestView[];
  outgoing: BorrowRequestView[];
}

export function BorrowRequestsDashboard({
  incoming,
  outgoing,
}: BorrowRequestsDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabKey>(
    incoming.length > 0 ? "INCOMING" : "OUTGOING",
  );
  const [statusFilter, setStatusFilter] = useState<FilterKey>("ALL");

  const activeList = activeTab === "INCOMING" ? incoming : outgoing;

  const filteredRequests = useMemo(() => {
    return activeList.filter((req) => {
      if (statusFilter === "ALL") return true;
      if (statusFilter === "ACTIVE") {
        return ACTIVE_BORROW_STATUSES.includes(req.status);
      }
      if (statusFilter === "COMPLETED") {
        return req.status === "RETURNED";
      }
      return req.status === "REJECTED" || req.status === "CANCELLED";
    });
  }, [activeList, statusFilter]);

  const filterChips: { key: FilterKey; label: string }[] = [
    { key: "ALL", label: "Tümü" },
    { key: "ACTIVE", label: "Aktif Süreçler" },
    { key: "COMPLETED", label: "Tamamlananlar" },
    { key: "CLOSED", label: "İptal / Red" },
  ];

  return (
    <div className="space-y-5">
      {/* Sekmeler */}
      <div
        role="tablist"
        aria-label="Paylaşım talepleri sekmeleri"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-surface-muted/60 p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "INCOMING"}
          onClick={() => setActiveTab("INCOMING")}
          className={cn(
            "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors",
            activeTab === "INCOMING"
              ? "bg-surface text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Inbox className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Gelen Talepler</span>
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">
            {incoming.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "OUTGOING"}
          onClick={() => setActiveTab("OUTGOING")}
          className={cn(
            "flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors",
            activeTab === "OUTGOING"
              ? "bg-surface text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Send className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Gönderdiğim Talepler</span>
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">
            {outgoing.length}
          </span>
        </button>
      </div>

      {/* Durum Filtre Çipleri */}
      <div
        role="group"
        aria-label="Talep durumu filtresi"
        className="flex flex-wrap items-center gap-2"
      >
        {filterChips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            aria-pressed={statusFilter === chip.key}
            onClick={() => setStatusFilter(chip.key)}
            className={cn(
              "min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
              statusFilter === chip.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground",
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Talep Kartları */}
      {filteredRequests.length === 0 ? (
        <EmptyState
          icon={activeTab === "INCOMING" ? Inbox : Send}
          title={
            activeTab === "INCOMING"
              ? "Bu filtrede gelen talep bulunmuyor"
              : "Bu filtrede gönderdiğiniz talep bulunmuyor"
          }
          description={
            activeTab === "INCOMING"
              ? "Komşularınız paylaştığınız eşyalar için ödünç talebi gönderdiğinde buradan tek tıkla onaylayıp 6 haneli teslim kodu üretebilirsiniz."
              : "Mahallenizdeki eşyaları keşfedip müsait günleri seçerek ilk ödünç talebinizi gönderebilirsiniz."
          }
          actionSlot={
            <Button asChild size="sm">
              <Link href="/kesfet">
                <Compass className="h-4 w-4" aria-hidden="true" />
                <span>Yakın Çevreyi Keşfet</span>
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredRequests.map((request) => (
            <BorrowRequestCard key={request.id} request={request} />
          ))}
        </div>
      )}
    </div>
  );
}
