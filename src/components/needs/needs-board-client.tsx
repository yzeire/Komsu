"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  HandHeart,
  MapPin,
  Megaphone,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Star,
  XCircle,
} from "lucide-react";
import {
  createNeedRequestAction,
  offerNeedHelpAction,
  updateNeedStatusAction,
} from "@/app/actions/need-actions";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ITEM_CATEGORY_LABELS,
  NEED_REQUEST_STATUS_BADGES,
  NEED_URGENCY_BADGES,
} from "@/lib/constants/status-badges";
import type {
  NeedMatchedItemPreview,
  NeedRequestCardView,
} from "@/lib/needs/need-service";
import { cn } from "@/lib/utils";
import {
  ITEM_CATEGORIES,
  NEED_URGENCIES,
  type ItemCategoryValue,
  type NeedUrgencyValue,
} from "@/lib/validations/enums";

export interface NeedsBoardClientProps {
  initialNeeds: NeedRequestCardView[];
  isAuthenticated: boolean;
  neighborhoodLabel: string;
}

const QUICK_NEED_TEMPLATES: ReadonlyArray<{
  title: string;
  description: string;
  category: ItemCategoryValue;
  urgency: NeedUrgencyValue;
}> = [
  {
    title: "Bu hafta sonu matkap lazım",
    description:
      "Cumartesi öğleden sonra duvar rafı montajı yapacağım. 1 günlüğüne darbeli matkap ve temel uç setini ödünç verebilecek komşu var mı?",
    category: "TOOLS",
    urgency: "HIGH",
  },
  {
    title: "Perde asmak için katlanır merdiven arıyorum",
    description:
      "Birkaç saatliğine güvenli 4-5 basamaklı ev merdiveni ödünç alabilir miyim? Aynı gün tertemiz iade ederim.",
    category: "TOOLS",
    urgency: "MEDIUM",
  },
  {
    title: "Hafta sonu doğa yürüyüşü için kamp çadırı veya mat",
    description:
      "İki günlük kamp planımız var. Temiz kullanılmış 2 kişilik çadır veya uyku matı paylaşabilecek komşular yazabilir mi?",
    category: "CAMPING",
    urgency: "LOW",
  },
];

function formatDateTr(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
  }).format(d);
}

export function NeedsBoardClient({
  initialNeeds,
  isAuthenticated,
  neighborhoodLabel,
}: NeedsBoardClientProps) {
  const [needs, setNeeds] = useState<NeedRequestCardView[]>(initialNeeds);
  const [selectedCategory, setSelectedCategory] = useState<
    ItemCategoryValue | "ALL"
  >("ALL");
  const [selectedUrgency, setSelectedUrgency] = useState<
    NeedUrgencyValue | "ALL"
  >("ALL");

  // İlan açma formu durumu
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ItemCategoryValue>("TOOLS");
  const [urgency, setUrgency] = useState<NeedUrgencyValue>("MEDIUM");
  const [neededFrom, setNeededFrom] = useState("");
  const [neededUntil, setNeededUntil] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // AI eşleştirme sonuç geri bildirimi
  const [lastMatchBanner, setLastMatchBanner] = useState<{
    message: string;
    matchedItems: NeedMatchedItemPreview[];
    notificationsDispatched: number;
  } | null>(null);

  // Kart bazlı teklif / durum geri bildirimi
  const [cardFeedback, setCardFeedback] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});
  const [selectedItemByNeed, setSelectedItemByNeed] = useState<
    Record<string, string>
  >({});
  const [activeNeedId, setActiveNeedId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredNeeds = useMemo(() => {
    return needs.filter((n) => {
      if (selectedCategory !== "ALL" && n.category !== selectedCategory) {
        return false;
      }
      if (selectedUrgency !== "ALL" && n.urgency !== selectedUrgency) {
        return false;
      }
      return true;
    });
  }, [needs, selectedCategory, selectedUrgency]);

  function applyTemplate(tpl: (typeof QUICK_NEED_TEMPLATES)[number]) {
    setTitle(tpl.title);
    setDescription(tpl.description);
    setCategory(tpl.category);
    setUrgency(tpl.urgency);
    setFormError(null);
    setFieldErrors({});
  }

  function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    startTransition(async () => {
      const res = await createNeedRequestAction({
        title,
        description,
        category,
        urgency,
        neededFrom: neededFrom || undefined,
        neededUntil: neededUntil || undefined,
      });

      if (!res.ok) {
        setFormError(res.message);
        if (res.fieldErrors) {
          setFieldErrors(res.fieldErrors);
        }
        return;
      }

      if (res.needRequest) {
        setNeeds((prev) => [res.needRequest!, ...prev]);
      }

      setLastMatchBanner({
        message: res.message,
        matchedItems: res.matchedItems ?? [],
        notificationsDispatched: res.notificationsDispatched ?? 0,
      });

      setTitle("");
      setDescription("");
      setNeededFrom("");
      setNeededUntil("");
      setFormOpen(false);
    });
  }

  function handleOneClickOffer(need: NeedRequestCardView) {
    const preselectedItemId =
      selectedItemByNeed[need.id] ?? need.viewerMatchingItems[0]?.id;

    setActiveNeedId(need.id);
    startTransition(async () => {
      const res = await offerNeedHelpAction({
        needRequestId: need.id,
        itemId: preselectedItemId || undefined,
      });

      setActiveNeedId(null);

      if (!res.ok) {
        setCardFeedback((prev) => ({
          ...prev,
          [need.id]: { ok: false, text: res.message },
        }));
        return;
      }

      setCardFeedback((prev) => ({
        ...prev,
        [need.id]: { ok: true, text: res.message },
      }));

      setNeeds((prev) =>
        prev.map((item) => {
          if (item.id !== need.id) return item;
          return {
            ...item,
            status: res.updatedStatus ?? "MATCHED",
            viewerHasOffered: true,
            offersCount: item.offersCount + 1,
            offers: res.offer ? [res.offer, ...item.offers] : item.offers,
          };
        }),
      );
    });
  }

  function handleUpdateStatus(
    needId: string,
    status: "FULFILLED" | "CLOSED",
  ) {
    setActiveNeedId(needId);
    startTransition(async () => {
      const res = await updateNeedStatusAction({
        needRequestId: needId,
        status,
      });
      setActiveNeedId(null);

      if (!res.ok) {
        setCardFeedback((prev) => ({
          ...prev,
          [needId]: { ok: false, text: res.message },
        }));
        return;
      }

      setCardFeedback((prev) => ({
        ...prev,
        [needId]: { ok: true, text: res.message },
      }));

      setNeeds((prev) =>
        prev.map((n) => (n.id === needId ? { ...n, status } : n)),
      );
    });
  }

  return (
    <div className="space-y-8">
      {/* Üst Başlık ve İlan Açma Aksiyonu */}
      <section className="rounded-3xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Yapay Zekâ Akıllı Eşleştirme • {neighborhoodLabel}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Mahalle İhtiyaç Panosu (“İhtiyacım Var”)
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Aradığın eşya henüz listelenmediyse kısa bir ihtiyaç ilanı aç.
              Yapay zekâmız ilanını mahalle yarıçapındaki mevcut eşyalarla
              semantik olarak eşleştirip ilgili komşulara nazik bir bildirim
              önerisi iletsin.
            </p>
          </div>

          {isAuthenticated ? (
            <Button
              type="button"
              onClick={() => setFormOpen((prev) => !prev)}
              className="min-h-11 gap-2 rounded-xl px-5"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>
                {formOpen ? "Formu Gizle" : "İhtiyacım Var İlanı Aç"}
              </span>
            </Button>
          ) : (
            <Link
              href="/giris"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-95"
            >
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              <span>İhtiyaç Açmak İçin Giriş Yap</span>
            </Link>
          )}
        </div>

        {/* İlan Açma Formu */}
        {formOpen && isAuthenticated ? (
          <form
            onSubmit={handleCreateSubmit}
            className="mt-6 space-y-5 border-t border-border pt-6"
          >
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                Hızlı Örnek Şablonlar (tek tıkla doldur):
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_NEED_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                  >
                    <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
                    <span>{tpl.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {formError ? (
              <div
                role="alert"
                className="rounded-xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-sm font-medium text-status-danger-fg"
              >
                {formError}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="need-title"
                  className="text-sm font-semibold text-foreground"
                >
                  Ne Lazım? (Başlık)
                </label>
                <input
                  id="need-title"
                  name="title"
                  type="text"
                  required
                  minLength={4}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Bu hafta sonu raf montajı için matkap lazım"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                {fieldErrors.title ? (
                  <p className="text-xs text-status-danger-fg">
                    {fieldErrors.title}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="need-category"
                  className="text-sm font-semibold text-foreground"
                >
                  Kategori
                </label>
                <select
                  id="need-category"
                  name="category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as ItemCategoryValue)
                  }
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  {ITEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {ITEM_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="need-urgency"
                  className="text-sm font-semibold text-foreground"
                >
                  Aciliyet Durumu
                </label>
                <select
                  id="need-urgency"
                  name="urgency"
                  value={urgency}
                  onChange={(e) =>
                    setUrgency(e.target.value as NeedUrgencyValue)
                  }
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  {NEED_URGENCIES.map((u) => (
                    <option key={u} value={u}>
                      {NEED_URGENCY_BADGES[u].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="need-from"
                  className="text-sm font-semibold text-foreground"
                >
                  Başlangıç Tarihi (İsteğe bağlı)
                </label>
                <input
                  id="need-from"
                  type="date"
                  value={neededFrom}
                  onChange={(e) => setNeededFrom(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="need-until"
                  className="text-sm font-semibold text-foreground"
                >
                  İade / Bitiş Tarihi (İsteğe bağlı)
                </label>
                <input
                  id="need-until"
                  type="date"
                  value={neededUntil}
                  onChange={(e) => setNeededUntil(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                />
                {fieldErrors.neededUntil ? (
                  <p className="text-xs text-status-danger-fg">
                    {fieldErrors.neededUntil}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="need-description"
                  className="text-sm font-semibold text-foreground"
                >
                  Kısa Açıklama
                </label>
                <textarea
                  id="need-description"
                  name="description"
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ne için ve ne kadar süreyle gerektiğini yaz. Gizliliğin için açık sokak/daire numarası ekleme."
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                {fieldErrors.description ? (
                  <p className="text-xs text-status-danger-fg">
                    {fieldErrors.description}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck
                  className="h-4 w-4 text-status-success-fg"
                  aria-hidden="true"
                />
                Konumun ~500m mahalle yarıçapıyla bulanıklaştırılır; spam
                koruması aktiftir.
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setFormOpen(false)}
                >
                  Vazgeç
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending
                    ? "Yapay Zekâ Eşleştiriyor..."
                    : "İhtiyaç İlanını Yayınla & Eşleştir"}
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </section>

      {/* AI Semantik Eşleştirme Geri Bildirim Banner'ı */}
      {lastMatchBanner ? (
        <section
          aria-live="polite"
          className="rounded-2xl border border-status-success-border bg-status-success-bg/60 p-5"
        >
          <div className="flex items-start gap-3">
            <Sparkles
              className="mt-0.5 h-5 w-5 shrink-0 text-status-success-fg"
              aria-hidden="true"
            />
            <div className="flex-1 space-y-3">
              <p className="text-sm font-semibold text-status-success-fg">
                {lastMatchBanner.message}
              </p>

              {lastMatchBanner.matchedItems.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {lastMatchBanner.matchedItems.slice(0, 4).map((m) => (
                    <Link
                      key={m.itemId}
                      href={`/ilan/${m.itemId}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-status-success-border/70 bg-surface px-3.5 py-2.5 text-xs transition-colors hover:border-primary"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">
                          {m.itemTitle}
                        </p>
                        <p className="text-muted-foreground">
                          {m.ownerDisplayName} • {m.distanceLabel} • %
                          {Math.round(m.combinedScore * 100)} eşleşme
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-status-success-bg px-2 py-0.5 font-semibold text-status-success-fg">
                        {m.notified ? "Bildirildi" : "Eşleşti"}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Filtre Şeridi */}
      <section
        aria-label="İhtiyaç ilanları filtreleri"
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Kategoriye göre filtrele"
            value={selectedCategory}
            onChange={(e) =>
              setSelectedCategory(
                e.target.value as ItemCategoryValue | "ALL",
              )
            }
            className="min-h-10 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Tüm Kategoriler</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {ITEM_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <select
            aria-label="Aciliyete göre filtrele"
            value={selectedUrgency}
            onChange={(e) =>
              setSelectedUrgency(e.target.value as NeedUrgencyValue | "ALL")
            }
            className="min-h-10 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
          >
            <option value="ALL">Tüm Aciliyetler</option>
            {NEED_URGENCIES.map((u) => (
              <option key={u} value={u}>
                {NEED_URGENCY_BADGES[u].label}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs font-medium text-muted-foreground">
          Mahallende <strong>{filteredNeeds.length}</strong> aktif ihtiyaç
          ilanı gösteriliyor
        </p>
      </section>

      {/* İhtiyaç Kartları Listesi */}
      {filteredNeeds.length === 0 ? (
        <EmptyState
          title="Bu filtrede aktif ihtiyaç ilanı bulunmuyor"
          description="Aradığın bir eşya varsa hemen ilk ihtiyaç ilanını sen açabilir veya filtreleri temizleyerek tüm komşu çağrılarını görebilirsin."
          actionSlot={
            isAuthenticated ? (
              <Button type="button" onClick={() => setFormOpen(true)}>
                İhtiyacım Var İlanı Aç
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredNeeds.map((need) => {
            const urgencyMeta = NEED_URGENCY_BADGES[need.urgency];
            const statusMeta = NEED_REQUEST_STATUS_BADGES[need.status];
            const fromLabel = formatDateTr(need.neededFromIso);
            const untilLabel = formatDateTr(need.neededUntilIso);
            const feedback = cardFeedback[need.id];
            const isBusy = isPending && activeNeedId === need.id;
            const isClosedOrDone =
              need.status === "FULFILLED" || need.status === "CLOSED";

            return (
              <article
                key={need.id}
                id={`need-${need.id}`}
                className={cn(
                  "flex flex-col justify-between gap-4 rounded-2xl border bg-surface p-5 shadow-xs transition-colors",
                  need.viewerMatchingItems.length > 0 && !need.viewerHasOffered
                    ? "border-primary/50"
                    : "border-border",
                )}
              >
                <div className="space-y-3">
                  {/* Üst Rozetler */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge meta={urgencyMeta} />
                      <StatusBadge meta={statusMeta} />
                      <span className="rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {ITEM_CATEGORY_LABELS[need.category]}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                      <MapPin
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                      {need.distanceLabel}
                    </span>
                  </div>

                  {/* Başlık & Açıklama */}
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-foreground sm:text-lg">
                      <SafeUserText text={need.title} allowNewlines={false} />
                    </h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      <SafeUserText text={need.description} />
                    </p>
                  </div>

                  {/* Tarih ve Komşu Bilgisi */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                      <Star
                        className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                        aria-hidden="true"
                      />
                      {need.requesterDisplayName} (
                      {need.requesterTrustScore.toFixed(1)})
                    </span>
                    <span>{need.neighborhoodLabel}</span>
                    {fromLabel ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {fromLabel}
                        {untilLabel ? ` – ${untilLabel}` : ""}
                      </span>
                    ) : null}
                  </div>

                  {/* Kullanıcının Eşleşen Eşyası Varsa AI Önerisi */}
                  {need.viewerMatchingItems.length > 0 &&
                  !need.viewerIsRequester &&
                  !isClosedOrDone ? (
                    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs">
                      <p className="inline-flex items-center gap-1.5 font-semibold text-primary">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        AI Eşleşme: Sende uygun eşya var!
                      </p>
                      <div className="mt-2">
                        <label
                          htmlFor={`match-select-${need.id}`}
                          className="sr-only"
                        >
                          Teklif edilecek eşyanı seç
                        </label>
                        <select
                          id={`match-select-${need.id}`}
                          value={
                            selectedItemByNeed[need.id] ??
                            need.viewerMatchingItems[0]!.id
                          }
                          onChange={(e) =>
                            setSelectedItemByNeed((prev) => ({
                              ...prev,
                              [need.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground"
                        >
                          {need.viewerMatchingItems.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title} (%{Math.round(m.matchScore * 100)}{" "}
                              uyum)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : null}

                  {/* Gelen Komşu Teklifleri (İhtiyaç Sahibine Görünür) */}
                  {need.viewerIsRequester && need.offers.length > 0 ? (
                    <div className="space-y-2 rounded-xl border border-status-success-border/60 bg-status-success-bg/40 p-3">
                      <p className="text-xs font-semibold text-status-success-fg">
                        Gelen Komşu Destek Teklifleri ({need.offers.length})
                      </p>
                      <ul className="space-y-1.5">
                        {need.offers.map((offer) => (
                          <li
                            key={offer.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-foreground">
                                {offer.helperDisplayName}
                              </span>
                              {offer.itemTitle ? (
                                <span className="text-muted-foreground">
                                  {" "}
                                  • {offer.itemTitle}
                                </span>
                              ) : null}
                            </div>
                            {offer.itemId ? (
                              <Link
                                href={`/ilan/${offer.itemId}`}
                                className="font-semibold text-primary hover:underline"
                              >
                                Eşyayı İncele →
                              </Link>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {feedback ? (
                    <p
                      role="status"
                      className={cn(
                        "rounded-xl px-3 py-2 text-xs font-medium",
                        feedback.ok
                          ? "bg-status-success-bg text-status-success-fg"
                          : "bg-status-danger-bg text-status-danger-fg",
                      )}
                    >
                      {feedback.text}
                    </p>
                  ) : null}
                </div>

                {/* Alt Aksiyon Şeridi */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-xs text-muted-foreground">
                    {need.offersCount > 0
                      ? `${need.offersCount} komşu destek teklifi verdi`
                      : "İlk destek veren komşu sen ol"}
                  </span>

                  {need.viewerIsRequester ? (
                    !isClosedOrDone ? (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() =>
                            handleUpdateStatus(need.id, "FULFILLED")
                          }
                          className="gap-1.5"
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-status-success-fg"
                            aria-hidden="true"
                          />
                          <span>Karşılandı</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => handleUpdateStatus(need.id, "CLOSED")}
                          className="gap-1.5 text-muted-foreground"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Kapat</span>
                        </Button>
                      </div>
                    ) : null
                  ) : isAuthenticated ? (
                    need.viewerHasOffered ? (
                      <span className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-status-success-border bg-status-success-bg px-3.5 py-2 text-xs font-semibold text-status-success-fg">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Teklifin İletildi
                      </span>
                    ) : !isClosedOrDone ? (
                      <Button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleOneClickOffer(need)}
                        className="min-h-11 gap-2 rounded-xl px-4 text-xs font-semibold sm:text-sm"
                      >
                        <HandHeart className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {isBusy
                            ? "Gönderiliyor..."
                            : "Bende Var, Paylaşabilirim"}
                        </span>
                      </Button>
                    ) : null
                  ) : (
                    <Link
                      href="/giris"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                    >
                      <HandHeart className="h-4 w-4" aria-hidden="true" />
                      <span>Bende Var, Paylaşabilirim</span>
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
