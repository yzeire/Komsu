"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Sparkles,
  Tag,
  UploadCloud,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SafeUserText } from "@/components/ui/safe-text";
import {
  ITEM_CATEGORY_LABELS,
  ITEM_CONDITION_BADGES,
} from "@/lib/constants/status-badges";
import {
  formatBytesTr,
  validateClientSelectedImageFile,
} from "@/lib/media/client-image-compressor";
import { cn } from "@/lib/utils";
import type {
  AiVisionSuggestion,
  UploadedItemImageInput,
} from "@/lib/validations/item-ai";

export type PhotoProcessingStage =
  | "idle"
  | "compressing"
  | "uploading"
  | "analyzing"
  | "ready"
  | "error";

export interface CompressionStats {
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  width: number;
  height: number;
}

export interface ItemPhotoDropzoneProps {
  uploadedImage: UploadedItemImageInput | null;
  previewUrl: string | null;
  stage: PhotoProcessingStage;
  compressionStats: CompressionStats | null;
  aiSuggestion: AiVisionSuggestion | null;
  aiApplied: boolean;
  errorMessage?: string | null;
  onFileSelected: (file: File) => void;
  onApplyAiSuggestion: (suggestion: AiVisionSuggestion) => void;
  onReanalyze?: () => void;
}

const STAGE_MESSAGES: Record<
  Exclude<PhotoProcessingStage, "idle" | "ready" | "error">,
  { title: string; detail: string; percent: number }
> = {
  compressing: {
    title: "Fotoğraf WebP formatına optimize ediliyor...",
    detail: "Hızlı yükleme için görsel boyutu küçültülüyor.",
    percent: 33,
  },
  uploading: {
    title: "Güvenli depolama alanına yükleniyor...",
    detail: "Sunucu tarafında MIME ve dosya imzası doğrulanıyor.",
    percent: 66,
  },
  analyzing: {
    title: "Gemini Vision fotoğrafı analiz ediyor...",
    detail: "Başlık, kategori, kullanım durumu ve etiketler hazırlanıyor.",
    percent: 90,
  },
};

export function ItemPhotoDropzone({
  uploadedImage,
  previewUrl,
  stage,
  compressionStats,
  aiSuggestion,
  aiApplied,
  errorMessage,
  onFileSelected,
  onApplyAiSuggestion,
  onReanalyze,
}: ItemPhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isBusy =
    stage === "compressing" || stage === "uploading" || stage === "analyzing";
  const activePreview = previewUrl ?? uploadedImage?.publicUrl ?? null;
  const displayError = errorMessage || localError;

  function handleCandidateFile(file: File | undefined) {
    if (!file || isBusy) {
      return;
    }
    const precheck = validateClientSelectedImageFile(file);
    if (!precheck.ok) {
      setLocalError(precheck.message);
      return;
    }
    setLocalError(null);
    onFileSelected(file);
  }

  function openFilePicker() {
    if (!isBusy) {
      inputRef.current?.click();
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        id="item-photo-file-input"
        type="file"
        accept="image/webp,image/jpeg,image/png,image/avif"
        className="sr-only"
        aria-label="Eşya fotoğrafı seç"
        disabled={isBusy}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          handleCandidateFile(picked);
          e.target.value = "";
        }}
      />

      {!activePreview ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Eşya fotoğrafı sürükle bırak veya seç"
          aria-disabled={isBusy}
          onClick={openFilePicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isBusy) {
              setIsDragging(true);
            }
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleCandidateFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-ring",
            isDragging
              ? "border-primary bg-surface-muted"
              : "border-border bg-surface-muted/40 hover:border-primary/60 hover:bg-surface-muted/70",
          )}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <UploadCloud className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-foreground">
            Eşyanın fotoğrafını buraya sürükleyin veya seçin
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
            Fotoğrafınız tarayıcınızda otomatik olarak WebP formatına
            sıkıştırılır; ardından yapay zekâ başlık, kategori ve açıklamayı
            saniyeler içinde önerir.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              <span>Fotoğraf Çek veya Seç</span>
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              WebP, JPEG, PNG, AVIF • Maks. 5 MB
            </span>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
          <div className="grid gap-4 p-4 sm:grid-cols-12">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-surface-muted sm:col-span-5">
              <Image
                src={activePreview}
                alt={
                  uploadedImage?.altText ??
                  "Yüklenen komşu paylaşım eşyası önizlemesi"
                }
                fill
                sizes="(max-width: 640px) 100vw, 320px"
                unoptimized={
                  activePreview.startsWith("data:") ||
                  activePreview.startsWith("blob:")
                }
                className="object-cover"
              />
              <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                <Badge variant="success">WebP Optimize</Badge>
                {compressionStats && compressionStats.savingsPercent > 0 ? (
                  <Badge variant="info">
                    %{compressionStats.savingsPercent} küçültüldü
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 sm:col-span-7">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    Görsel Önizleme Kartı
                  </p>
                  {compressionStats ? (
                    <span className="text-xs text-muted-foreground">
                      {formatBytesTr(compressionStats.originalBytes)} →{" "}
                      <strong className="text-foreground">
                        {formatBytesTr(compressionStats.compressedBytes)}
                      </strong>{" "}
                      ({compressionStats.width}×{compressionStats.height}px)
                    </span>
                  ) : uploadedImage ? (
                    <span className="text-xs text-muted-foreground">
                      {formatBytesTr(uploadedImage.sizeBytes)}
                    </span>
                  ) : null}
                </div>

                {uploadedImage?.altText ? (
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      Görsel Betimlemesi:{" "}
                    </span>
                    <SafeUserText
                      text={uploadedImage.altText}
                      allowNewlines={false}
                      maxLength={180}
                    />
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={openFilePicker}
                >
                  <ImagePlus aria-hidden="true" />
                  <span>Başka Fotoğraf Seç</span>
                </Button>

                {onReanalyze && uploadedImage ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={onReanalyze}
                  >
                    <RefreshCw aria-hidden="true" />
                    <span>AI ile Yeniden Analiz Et</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      {isBusy ? (
        <div
          role="status"
          aria-live="polite"
          className="space-y-2.5 rounded-2xl border border-status-info-border bg-status-info-bg p-4 text-status-info-fg"
        >
          <div className="flex items-center gap-2.5">
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold">
              {STAGE_MESSAGES[stage].title}
            </p>
          </div>
          <p className="text-xs opacity-90">{STAGE_MESSAGES[stage].detail}</p>
          <div
            aria-hidden="true"
            className="h-2 w-full overflow-hidden rounded-full bg-surface/70"
          >
            <div
              className="h-full rounded-full bg-primary transition-all duration-200"
              style={{ width: `${STAGE_MESSAGES[stage].percent}%` }}
            />
          </div>
        </div>
      ) : null}

      {displayError ? (
        <p
          role="alert"
          className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-xs font-medium text-status-danger-fg"
        >
          {displayError}
        </p>
      ) : null}

      {aiSuggestion && !isBusy ? (
        <div
          aria-label="Yapay zekâ eşya önerisi"
          className="space-y-3 rounded-2xl border border-primary/35 bg-surface-muted/60 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">
                  Gemini Yapay Zekâ Önerisi Hazır
                </p>
                <p className="text-xs text-muted-foreground">
                  Güven skoru: %{Math.round(aiSuggestion.confidence * 100)} •
                  Önerileri tek tıkla uygulayabilir veya aşağıdan
                  düzenleyebilirsiniz
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant={aiApplied ? "outline" : "default"}
              size="sm"
              onClick={() => onApplyAiSuggestion(aiSuggestion)}
            >
              {aiApplied ? (
                <>
                  <CheckCircle2 aria-hidden="true" />
                  <span>Öneri Uygulandı (Tekrar Uygula)</span>
                </>
              ) : (
                <>
                  <Sparkles aria-hidden="true" />
                  <span>AI Önerisini Tek Tıkla Uygula</span>
                </>
              )}
            </Button>
          </div>

          <div className="grid gap-2 rounded-xl border border-border bg-surface p-3 text-xs sm:grid-cols-2">
            <div>
              <span className="font-semibold text-muted-foreground">
                Önerilen Başlık:{" "}
              </span>
              <SafeUserText
                text={aiSuggestion.title}
                allowNewlines={false}
                maxLength={140}
                className="font-semibold text-foreground"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">
                {ITEM_CATEGORY_LABELS[aiSuggestion.category]}
              </Badge>
              <Badge variant="success">
                {ITEM_CONDITION_BADGES[aiSuggestion.condition].label}
              </Badge>
            </div>
            <div className="sm:col-span-2">
              <SafeUserText
                as="p"
                text={aiSuggestion.description}
                maxLength={300}
                className="leading-relaxed text-muted-foreground"
              />
            </div>
            {aiSuggestion.tags.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 sm:col-span-2">
                {aiSuggestion.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                  >
                    <Tag className="h-3 w-3 text-primary" aria-hidden="true" />
                    <SafeUserText
                      text={tag}
                      allowNewlines={false}
                      maxLength={32}
                    />
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
