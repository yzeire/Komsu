"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LocateFixed,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import {
  publishItemAction,
  updateItemAction,
} from "@/app/actions/item-actions";
import {
  ItemPhotoDropzone,
  type CompressionStats,
  type PhotoProcessingStage,
} from "@/components/items/item-photo-dropzone";
import {
  ItemStepper,
  type ItemWizardStepNumber,
} from "@/components/items/item-stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { SafeUserText } from "@/components/ui/safe-text";
import { useToast } from "@/components/ui/toast";
import {
  ITEM_CATEGORY_LABELS,
  ITEM_CONDITION_BADGES,
  ITEM_SHARING_TYPE_BADGES,
} from "@/lib/constants/status-badges";
import { compressImageFileToWebp } from "@/lib/media/client-image-compressor";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
  formatPublicNeighborhoodLabel,
  NEIGHBORHOOD_PRESETS,
} from "@/lib/security/location-privacy";
import { cn } from "@/lib/utils";
import {
  aiTagSchema,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ITEM_SHARING_TYPES,
  itemWizardStep1Schema,
  itemWizardStep2Schema,
  publishItemFormSchema,
  updateItemFormSchema,
  validateWithZod,
  type AiVisionSuggestion,
  type ItemCategoryValue,
  type ItemConditionValue,
  type ItemSharingTypeValue,
  type UploadedItemImageInput,
} from "@/lib/validations";

export interface ItemWizardInitialValues {
  itemId?: string;
  title: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  description: string;
  tags: string[];
  sharingType: ItemSharingTypeValue;
  maxBorrowDays: number;
  depositNote: string;
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  approxLat: number;
  approxLng: number;
  radiusMeters: number;
  existingImage: UploadedItemImageInput | null;
}

export interface ItemWizardFormProps {
  mode: "create" | "edit";
  userId: string;
  initialValues: ItemWizardInitialValues;
}

interface PersistedDraftPayload {
  step: ItemWizardStepNumber;
  title: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  description: string;
  tags: string[];
  sharingType: ItemSharingTypeValue;
  maxBorrowDays: number;
  depositNote: string;
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  approxLat: number;
  approxLng: number;
  radiusMeters: number;
  uploadedImage: UploadedItemImageInput | null;
  aiConfidence: number | null;
  savedAtIso: string;
}

const BORROW_DAY_PRESETS = [3, 7, 14, 30] as const;

const PRIVACY_RADIUS_OPTIONS = [
  {
    value: 500,
    label: "~500m (Önerilen)",
    hint: "Yürüme mesafesindeki yakın komşular",
  },
  {
    value: 750,
    label: "~750m Semt Çevresi",
    hint: "Birkaç sokak daha geniş paylaşım ağı",
  },
  {
    value: 1000,
    label: "~1000m Kampüs / Site",
    hint: "Yurt ve geniş yerleşkeler için",
  },
] as const;

function getDraftStorageKey(userId: string): string {
  return `komsu:item-draft:v1:${userId}`;
}

export function ItemWizardForm({
  mode,
  userId,
  initialValues,
}: ItemWizardFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const lastCompressedFileRef = useRef<File | null>(null);
  const draftHydratedRef = useRef(false);

  const [step, setStep] = useState<ItemWizardStepNumber>(1);
  const [draftRestored, setDraftRestored] = useState(false);

  // 1. Adım: Fotoğraf & AI Önerisi
  const [uploadedImage, setUploadedImage] =
    useState<UploadedItemImageInput | null>(initialValues.existingImage);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    initialValues.existingImage?.publicUrl ?? null,
  );
  const [photoStage, setPhotoStage] = useState<PhotoProcessingStage>(
    initialValues.existingImage ? "ready" : "idle",
  );
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [compressionStats, setCompressionStats] =
    useState<CompressionStats | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<AiVisionSuggestion | null>(
    null,
  );
  const [aiConfidence, setAiConfidence] = useState<number | null>(null);
  const [aiApplied, setAiApplied] = useState(false);

  const [title, setTitle] = useState(initialValues.title);
  const [category, setCategory] = useState<ItemCategoryValue>(
    initialValues.category,
  );
  const [condition, setCondition] = useState<ItemConditionValue>(
    initialValues.condition,
  );
  const [description, setDescription] = useState(initialValues.description);
  const [tags, setTags] = useState<string[]>(initialValues.tags);
  const [tagDraft, setTagDraft] = useState("");

  // 2. Adım: Paylaşım Koşulları
  const [sharingType, setSharingType] = useState<ItemSharingTypeValue>(
    initialValues.sharingType,
  );
  const [maxBorrowDays, setMaxBorrowDays] = useState<number>(
    initialValues.maxBorrowDays,
  );
  const [depositNote, setDepositNote] = useState(initialValues.depositNote);

  // 3. Adım: Yaklaşık Konum & Yayınla
  const [cityName, setCityName] = useState(initialValues.cityName);
  const [districtName, setDistrictName] = useState(initialValues.districtName);
  const [neighborhoodName, setNeighborhoodName] = useState(
    initialValues.neighborhoodName,
  );
  const [radiusMeters, setRadiusMeters] = useState(
    initialValues.radiusMeters || DEFAULT_PRIVACY_RADIUS_METERS,
  );
  const [approxCenter, setApproxCenter] = useState(() => {
    const blurred = blurCoordinates(
      { lat: initialValues.approxLat, lng: initialValues.approxLng },
      initialValues.radiusMeters || DEFAULT_PRIVACY_RADIUS_METERS,
    );
    return { lat: blurred.approxLat, lng: blurred.approxLng };
  });
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);

  // Yeni ilan modunda kaydedilmiş yerel taslağı geri yükle (.cursor/rules/03-ux.mdc + faz-5.md)
  useEffect(() => {
    if (mode !== "create" || typeof window === "undefined") {
      draftHydratedRef.current = true;
      return;
    }

    try {
      const raw = window.localStorage.getItem(getDraftStorageKey(userId));
      if (!raw) {
        draftHydratedRef.current = true;
        return;
      }

      const saved = JSON.parse(raw) as Partial<PersistedDraftPayload>;
      const hasContent = Boolean(
        (saved.title && saved.title.trim()) ||
          (saved.description && saved.description.trim()) ||
          saved.uploadedImage,
      );

      if (hasContent) {
        if (saved.step === 1 || saved.step === 2 || saved.step === 3) {
          setStep(saved.step);
        }
        if (typeof saved.title === "string") setTitle(saved.title);
        if (
          saved.category &&
          (ITEM_CATEGORIES as readonly string[]).includes(saved.category)
        ) {
          setCategory(saved.category);
        }
        if (
          saved.condition &&
          (ITEM_CONDITIONS as readonly string[]).includes(saved.condition)
        ) {
          setCondition(saved.condition);
        }
        if (typeof saved.description === "string") {
          setDescription(saved.description);
        }
        if (Array.isArray(saved.tags)) {
          setTags(saved.tags.slice(0, 8));
        }
        if (
          saved.sharingType &&
          (ITEM_SHARING_TYPES as readonly string[]).includes(saved.sharingType)
        ) {
          setSharingType(saved.sharingType);
        }
        if (
          typeof saved.maxBorrowDays === "number" &&
          saved.maxBorrowDays >= 1 &&
          saved.maxBorrowDays <= 90
        ) {
          setMaxBorrowDays(saved.maxBorrowDays);
        }
        if (typeof saved.depositNote === "string") {
          setDepositNote(saved.depositNote);
        }
        if (typeof saved.cityName === "string" && saved.cityName) {
          setCityName(saved.cityName);
        }
        if (typeof saved.districtName === "string" && saved.districtName) {
          setDistrictName(saved.districtName);
        }
        if (
          typeof saved.neighborhoodName === "string" &&
          saved.neighborhoodName
        ) {
          setNeighborhoodName(saved.neighborhoodName);
        }
        if (typeof saved.radiusMeters === "number") {
          setRadiusMeters(saved.radiusMeters);
        }
        if (
          typeof saved.approxLat === "number" &&
          typeof saved.approxLng === "number"
        ) {
          setApproxCenter({ lat: saved.approxLat, lng: saved.approxLng });
        }
        if (saved.uploadedImage && saved.uploadedImage.publicUrl) {
          setUploadedImage(saved.uploadedImage);
          setPreviewUrl(saved.uploadedImage.publicUrl);
          setPhotoStage("ready");
        }
        if (typeof saved.aiConfidence === "number") {
          setAiConfidence(saved.aiConfidence);
        }
        setDraftRestored(true);
      }
    } catch {
      // Bozuk yerel taslak varsa yoksay
    } finally {
      draftHydratedRef.current = true;
    }
  }, [mode, userId]);

  // Form taslağını otomatik kaydet (data URL çok büyükse yalnızca metin alanlarını sakla)
  useEffect(() => {
    if (
      mode !== "create" ||
      !draftHydratedRef.current ||
      typeof window === "undefined"
    ) {
      return;
    }

    const safeImageForStorage =
      uploadedImage && uploadedImage.publicUrl.length < 350_000
        ? uploadedImage
        : null;

    const payload: PersistedDraftPayload = {
      step,
      title,
      category,
      condition,
      description,
      tags,
      sharingType,
      maxBorrowDays,
      depositNote,
      cityName,
      districtName,
      neighborhoodName,
      approxLat: approxCenter.lat,
      approxLng: approxCenter.lng,
      radiusMeters,
      uploadedImage: safeImageForStorage,
      aiConfidence,
      savedAtIso: new Date().toISOString(),
    };

    try {
      window.localStorage.setItem(
        getDraftStorageKey(userId),
        JSON.stringify(payload),
      );
    } catch {
      // localStorage kotası dolarsa sessizce geç
    }
  }, [
    mode,
    userId,
    step,
    title,
    category,
    condition,
    description,
    tags,
    sharingType,
    maxBorrowDays,
    depositNote,
    cityName,
    districtName,
    neighborhoodName,
    approxCenter.lat,
    approxCenter.lng,
    radiusMeters,
    uploadedImage,
    aiConfidence,
  ]);

  function clearSavedDraft() {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(getDraftStorageKey(userId));
    }
    setStep(1);
    setTitle("");
    setCategory("TOOLS");
    setCondition("GOOD");
    setDescription("");
    setTags([]);
    setSharingType("BORROW");
    setMaxBorrowDays(7);
    setDepositNote("");
    setUploadedImage(null);
    setPreviewUrl(null);
    setPhotoStage("idle");
    setCompressionStats(null);
    setAiSuggestion(null);
    setAiConfidence(null);
    setAiApplied(false);
    setDraftRestored(false);
    setFieldErrors({});
    setFeedback(null);
    toast({
      tone: "info",
      title: "Taslak temizlendi",
      description: "Yeni bir eşya fotoğrafı seçerek baştan başlayabilirsiniz.",
    });
  }

  function applyAiSuggestionToFields(suggestion: AiVisionSuggestion) {
    setTitle(suggestion.title);
    setCategory(suggestion.category);
    setCondition(suggestion.condition);
    setDescription(suggestion.description);
    setTags(suggestion.tags);
    setAiConfidence(suggestion.confidence);
    setAiApplied(true);
    setUploadedImage((prev) =>
      prev ? { ...prev, altText: suggestion.altText } : prev,
    );
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.title;
      delete next.category;
      delete next.condition;
      delete next.description;
      return next;
    });
    toast({
      tone: "success",
      title: "AI önerisi forma uygulandı",
      description:
        "Başlık, kategori ve açıklamayı dilediğiniz gibi düzenleyebilirsiniz.",
    });
  }

  async function runGeminiAnalysisForFile(fileToAnalyze: File) {
    setPhotoStage("analyzing");
    setPhotoError(null);

    try {
      const aiForm = new FormData();
      aiForm.append("file", fileToAnalyze);
      if (title.trim()) {
        aiForm.append("hint", title.trim());
      }

      const aiRes = await fetch("/api/ai/analyze-item", {
        method: "POST",
        body: aiForm,
      });
      const aiJson = (await aiRes.json()) as {
        ok: boolean;
        suggestion?: AiVisionSuggestion;
        error?: { message?: string };
      };

      if (!aiRes.ok || !aiJson.ok || !aiJson.suggestion) {
        setPhotoStage("ready");
        toast({
          tone: "warning",
          title: "Fotoğraf yüklendi, AI önerisi atlandı",
          description:
            aiJson.error?.message ??
            "Bilgileri kendi cümlelerinizle doldurarak devam edebilirsiniz.",
        });
        return;
      }

      const suggestion = aiJson.suggestion;
      setAiSuggestion(suggestion);
      setAiConfidence(suggestion.confidence);
      setUploadedImage((prev) =>
        prev ? { ...prev, altText: suggestion.altText } : prev,
      );

      // Alanlar henüz boşsa sürtünmesiz UX için otomatik doldur
      if (!title.trim() && !description.trim()) {
        setTitle(suggestion.title);
        setCategory(suggestion.category);
        setCondition(suggestion.condition);
        setDescription(suggestion.description);
        setTags(suggestion.tags);
        setAiApplied(true);
      } else {
        setAiApplied(false);
      }

      setPhotoStage("ready");
    } catch {
      setPhotoStage("ready");
      toast({
        tone: "warning",
        title: "Fotoğraf hazır",
        description:
          "Yapay zekâ bağlantısı kurulamadı; eşya bilgilerini elle tamamlayabilirsiniz.",
      });
    }
  }

  async function handlePhotoSelected(rawFile: File) {
    setPhotoError(null);
    setFeedback(null);
    setPhotoStage("compressing");

    try {
      const compressed = await compressImageFileToWebp(rawFile);
      lastCompressedFileRef.current = compressed.file;
      setPreviewUrl(compressed.previewDataUrl);
      setCompressionStats({
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        savingsPercent: compressed.savingsPercent,
        width: compressed.width,
        height: compressed.height,
      });

      setPhotoStage("uploading");
      const uploadForm = new FormData();
      uploadForm.append("file", compressed.file);
      uploadForm.append(
        "altText",
        title.trim().length >= 3
          ? `${title.trim()} fotoğrafı`
          : "Komşu paylaşım eşyası fotoğrafı",
      );

      const uploadRes = await fetch("/api/items/upload-image", {
        method: "POST",
        body: uploadForm,
      });
      const uploadJson = (await uploadRes.json()) as {
        ok: boolean;
        image?: UploadedItemImageInput;
        error?: { message?: string };
      };

      if (!uploadRes.ok || !uploadJson.ok || !uploadJson.image) {
        setPhotoStage("error");
        const msg =
          uploadJson.error?.message ??
          "Fotoğraf yüklenirken bir hata oluştu. Lütfen tekrar deneyin.";
        setPhotoError(msg);
        return;
      }

      setUploadedImage(uploadJson.image);
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.image;
        return next;
      });

      await runGeminiAnalysisForFile(compressed.file);
    } catch (err) {
      setPhotoStage("error");
      setPhotoError(
        err instanceof Error
          ? err.message
          : "Fotoğraf optimize edilirken bir sorun oluştu.",
      );
    }
  }

  function handleAddTag() {
    const parsed = aiTagSchema.safeParse(tagDraft);
    if (!parsed.success) {
      setFieldErrors((prev) => ({
        ...prev,
        tags: parsed.error.issues[0]?.message ?? "Geçerli bir etiket girin.",
      }));
      return;
    }

    if (tags.length >= 8) {
      setFieldErrors((prev) => ({
        ...prev,
        tags: "En fazla 8 etiket ekleyebilirsiniz.",
      }));
      return;
    }

    if (!tags.includes(parsed.data)) {
      setTags((prev) => [...prev, parsed.data]);
    }
    setTagDraft("");
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.tags;
      return next;
    });
  }

  function handleRemoveTag(targetTag: string) {
    setTags((prev) => prev.filter((t) => t !== targetTag));
  }

  function validateStep1AndAdvance(): boolean {
    setFeedback(null);
    if (!uploadedImage) {
      setFieldErrors({
        image: "Devam etmeden önce eşyanın bir fotoğrafını yüklemelisiniz.",
      });
      setFeedback({
        tone: "danger",
        text: "Lütfen 1. adımda eşyanın fotoğrafını yükleyin.",
      });
      return false;
    }

    const check = validateWithZod(itemWizardStep1Schema, {
      title,
      category,
      condition,
      description,
      tags,
      image: uploadedImage,
    });

    if (!check.ok) {
      const mapped: Record<string, string> = {};
      for (const [k, msgs] of Object.entries(check.fieldErrors)) {
        if (msgs[0]) {
          mapped[k.startsWith("image.") ? "image" : k] = msgs[0];
        }
      }
      setFieldErrors(mapped);
      setFeedback({ tone: "danger", text: check.message });
      return false;
    }

    setFieldErrors({});
    setStep(2);
    return true;
  }

  function validateStep2AndAdvance(): boolean {
    setFeedback(null);
    const check = validateWithZod(itemWizardStep2Schema, {
      sharingType,
      maxBorrowDays,
      depositNote: depositNote.trim() || undefined,
    });

    if (!check.ok) {
      const mapped: Record<string, string> = {};
      for (const [k, msgs] of Object.entries(check.fieldErrors)) {
        if (msgs[0]) {
          mapped[k] = msgs[0];
        }
      }
      setFieldErrors(mapped);
      setFeedback({ tone: "danger", text: check.message });
      return false;
    }

    setFieldErrors({});
    setStep(3);
    return true;
  }

  function handleStepperNavigation(targetStep: ItemWizardStepNumber) {
    if (targetStep === step) {
      return;
    }
    if (targetStep < step) {
      setFeedback(null);
      setStep(targetStep);
      return;
    }
    if (targetStep === 2) {
      validateStep1AndAdvance();
      return;
    }
    if (targetStep === 3) {
      if (step === 1) {
        const ok1 = validateStep1AndAdvance();
        if (ok1) {
          validateStep2AndAdvance();
        }
      } else {
        validateStep2AndAdvance();
      }
    }
  }

  function applyNeighborhoodPreset(presetId: string) {
    const found = NEIGHBORHOOD_PRESETS.find((p) => p.id === presetId);
    if (!found) {
      return;
    }
    const blurred = blurCoordinates(found.center, radiusMeters);
    setCityName(found.cityName);
    setDistrictName(found.districtName);
    setNeighborhoodName(found.neighborhoodName);
    setApproxCenter({ lat: blurred.approxLat, lng: blurred.approxLng });
    setGeoStatus(
      `${found.neighborhoodName} (${found.districtName}) için ~${radiusMeters}m mahalle merkezi seçildi.`,
    );
  }

  function handleDetectBrowserApproximateLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus(
        "Tarayıcınız konum servisini desteklemiyor. Mahallenizi listeden seçebilirsiniz.",
      );
      return;
    }

    setGeoStatus("Yaklaşık mahalle hücreniz hesaplanıyor...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const blurred = blurCoordinates(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          radiusMeters,
        );
        setApproxCenter({ lat: blurred.approxLat, lng: blurred.approxLng });
        setGeoStatus(
          `Konumunuz anında ~${blurred.approxRadiusMeters}m mahalle hücresine bulanıklaştırıldı. Tam ev konumunuz kaydedilmedi.`,
        );
      },
      () => {
        setGeoStatus(
          "Konum izni verilmedi. Mahalle ve ilçe adını yazarak güvenle devam edebilirsiniz.",
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }

  function handleFinalSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    if (!uploadedImage) {
      setStep(1);
      setFieldErrors({
        image: "İlanı yayınlamak için eşyanın bir fotoğrafını yüklemelisiniz.",
      });
      return;
    }

    if (mode === "edit" && initialValues.itemId) {
      const updatePayload = {
        itemId: initialValues.itemId,
        title,
        category,
        condition,
        description,
        tags,
        image: uploadedImage,
        sharingType,
        maxBorrowDays,
        depositNote: depositNote.trim() || undefined,
        cityName,
        districtName,
        neighborhoodName,
        location: {
          lat: approxCenter.lat,
          lng: approxCenter.lng,
          radiusMeters,
        },
      };

      const check = validateWithZod(updateItemFormSchema, updatePayload);
      if (!check.ok) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(check.fieldErrors)) {
          if (msgs[0]) {
            mapped[k] = msgs[0];
          }
        }
        setFieldErrors(mapped);
        setFeedback({ tone: "danger", text: check.message });
        return;
      }

      startTransition(async () => {
        const result = await updateItemAction(updatePayload);
        if (!result.ok) {
          setFeedback({ tone: "danger", text: result.message });
          toast({
            tone: "danger",
            title: "Güncelleme başarısız",
            description: result.message,
          });
          return;
        }

        toast({
          tone: "success",
          title: "İlan güncellendi",
          description: result.message,
        });
        router.push(result.redirectTo ?? `/ilan/${initialValues.itemId}`);
        router.refresh();
      });
      return;
    }

    const createPayload = {
      title,
      category,
      condition,
      description,
      tags,
      image: uploadedImage,
      sharingType,
      maxBorrowDays,
      depositNote: depositNote.trim() || undefined,
      cityName,
      districtName,
      neighborhoodName,
      location: {
        lat: approxCenter.lat,
        lng: approxCenter.lng,
        radiusMeters,
      },
      aiConfidence,
    };

    const check = validateWithZod(publishItemFormSchema, createPayload);
    if (!check.ok) {
      const mapped: Record<string, string> = {};
      for (const [k, msgs] of Object.entries(check.fieldErrors)) {
        if (msgs[0]) {
          mapped[k] = msgs[0];
        }
      }
      setFieldErrors(mapped);
      setFeedback({ tone: "danger", text: check.message });
      return;
    }

    startTransition(async () => {
      const result = await publishItemAction(createPayload);
      if (!result.ok) {
        setFeedback({ tone: "danger", text: result.message });
        toast({
          tone: "danger",
          title: "İlan yayınlanamadı",
          description: result.message,
        });
        if (result.redirectTo) {
          router.push(result.redirectTo);
        }
        return;
      }

      if (typeof window !== "undefined") {
        window.localStorage.removeItem(getDraftStorageKey(userId));
      }

      toast({
        tone: "success",
        title: "Eşyanız mahallede yayında!",
        description: result.message,
      });
      router.push(result.redirectTo ?? "/profil");
      router.refresh();
    });
  }

  const isBusyPhoto =
    photoStage === "compressing" ||
    photoStage === "uploading" ||
    photoStage === "analyzing";

  const previewLocationLabel = formatPublicNeighborhoodLabel({
    neighborhoodName,
    districtName,
    cityName,
    approxRadiusMeters: radiusMeters,
  });

  return (
    <div className="space-y-6">
      <ItemStepper
        currentStep={step}
        onSelectStep={handleStepperNavigation}
        disabled={isPending || isBusyPhoto}
      />

      {mode === "create" && draftRestored ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-status-info-border bg-status-info-bg px-4 py-3 text-xs text-status-info-fg"
        >
          <span>
            Önceki oturumdan kalan eşya taslağınız otomatik geri yüklendi.
            Kaldığınız yerden devam edebilirsiniz.
          </span>
          <button
            type="button"
            onClick={clearSavedDraft}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-status-info-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Taslağı Temizle</span>
          </button>
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.tone === "danger" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2.5 rounded-2xl border p-4 text-sm font-medium",
            feedback.tone === "danger"
              ? "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
              : "border-status-success-border bg-status-success-bg text-status-success-fg",
          )}
        >
          {feedback.tone === "danger" ? (
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <Card className="p-5 sm:p-7">
        <form onSubmit={handleFinalSubmit} noValidate className="space-y-6">
          {step === 1 ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Fotoğraf Yükle &amp; Yapay Zekâ Önerisini İncele
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Eşyanın net bir fotoğrafını seçin; Gemini Vision başlık,
                  kategori ve açıklamayı sizin için hazırlasın.
                </p>
              </div>

              <ItemPhotoDropzone
                uploadedImage={uploadedImage}
                previewUrl={previewUrl}
                stage={photoStage}
                compressionStats={compressionStats}
                aiSuggestion={aiSuggestion}
                aiApplied={aiApplied}
                errorMessage={photoError || fieldErrors.image}
                onFileSelected={handlePhotoSelected}
                onApplyAiSuggestion={applyAiSuggestionToFields}
                onReanalyze={
                  lastCompressedFileRef.current
                    ? () => {
                        if (lastCompressedFileRef.current) {
                          void runGeminiAnalysisForFile(
                            lastCompressedFileRef.current,
                          );
                        }
                      }
                    : undefined
                }
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="item-title"
                      className="text-sm font-medium text-foreground"
                    >
                      Eşya Başlığı
                    </label>
                    <span className="text-xs text-muted-foreground">
                      {title.length}/140
                    </span>
                  </div>
                  <Input
                    id="item-title"
                    value={title}
                    maxLength={140}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Örn: Bosch Darbeli Matkap ve Uç Seti"
                    aria-invalid={Boolean(fieldErrors.title)}
                  />
                  {fieldErrors.title ? (
                    <p role="alert" className="text-xs text-status-danger-fg">
                      {fieldErrors.title}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="item-category"
                    className="text-sm font-medium text-foreground"
                  >
                    Kategori
                  </label>
                  <select
                    id="item-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as ItemCategoryValue)
                    }
                    aria-invalid={Boolean(fieldErrors.category)}
                    className="flex min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground shadow-2xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {ITEM_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {ITEM_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <fieldset className="space-y-1.5">
                  <legend className="text-sm font-medium text-foreground">
                    Kullanım Durumu
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {ITEM_CONDITIONS.map((cond) => {
                      const active = condition === cond;
                      return (
                        <button
                          key={cond}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setCondition(cond)}
                          className={cn(
                            "flex min-h-11 items-center justify-center rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-surface text-foreground hover:bg-surface-muted",
                          )}
                        >
                          {ITEM_CONDITION_BADGES[cond].label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="item-description"
                    className="text-sm font-medium text-foreground"
                  >
                    Eşya Açıklaması
                  </label>
                  <span className="text-xs text-muted-foreground">
                    {description.length}/3000
                  </span>
                </div>
                <Textarea
                  id="item-description"
                  rows={4}
                  maxLength={3000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Eşyanın hangi işler için uygun olduğunu, yanında hangi parçaların/uçların verileceğini kısaca belirtin."
                  aria-invalid={Boolean(fieldErrors.description)}
                />
                {fieldErrors.description ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.description}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="item-tag-input"
                  className="block text-sm font-medium text-foreground"
                >
                  Arama Etiketleri{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    (Semantik arama için AI önerir, en fazla 8 etiket)
                  </span>
                </label>
                <div className="flex gap-2">
                  <Input
                    id="item-tag-input"
                    value={tagDraft}
                    maxLength={32}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Örn: matkap, montaj, alet"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddTag}
                    disabled={!tagDraft.trim() || tags.length >= 8}
                  >
                    <Plus aria-hidden="true" />
                    <span>Ekle</span>
                  </Button>
                </div>
                {fieldErrors.tags ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.tags}
                  </p>
                ) : null}

                {tags.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground"
                      >
                        <Tag
                          className="h-3 w-3 text-primary"
                          aria-hidden="true"
                        />
                        <SafeUserText
                          text={tag}
                          allowNewlines={false}
                          maxLength={32}
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          aria-label={`${tag} etiketini kaldır`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-surface hover:text-foreground"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex justify-end border-t border-border pt-4">
                <Button
                  type="button"
                  disabled={isBusyPhoto}
                  onClick={validateStep1AndAdvance}
                >
                  <span>2. Adıma Geç: Paylaşım Koşulları</span>
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Paylaşım Koşullarını Belirle
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Eşyayı ödünç mü yoksa dayanışma hediyesi olarak mı
                  paylaşacağınızı ve maksimum süreyi seçin.
                </p>
              </div>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-medium text-foreground">
                  Paylaşım Türü
                </legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  {ITEM_SHARING_TYPES.map((st) => {
                    const meta = ITEM_SHARING_TYPE_BADGES[st];
                    const active = sharingType === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSharingType(st)}
                        className={cn(
                          "flex min-h-20 flex-col justify-between rounded-2xl border p-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                          active
                            ? "border-primary bg-surface shadow-xs"
                            : "border-border bg-surface-muted/40 hover:bg-surface-muted",
                        )}
                      >
                        <span className="text-sm font-bold text-foreground">
                          {meta.label}
                        </span>
                        <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {meta.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-2">
                <label
                  htmlFor="item-max-borrow-days"
                  className="block text-sm font-medium text-foreground"
                >
                  Maksimum Ödünç Süresi (Gün)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {BORROW_DAY_PRESETS.map((days) => {
                    const selected = maxBorrowDays === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setMaxBorrowDays(days)}
                        aria-pressed={selected}
                        className={cn(
                          "min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-surface text-foreground hover:bg-surface-muted",
                        )}
                      >
                        {days} Gün
                      </button>
                    );
                  })}

                  <div className="w-28">
                    <Input
                      id="item-max-borrow-days"
                      type="number"
                      min={1}
                      max={90}
                      value={maxBorrowDays}
                      onChange={(e) =>
                        setMaxBorrowDays(
                          Math.max(
                            1,
                            Math.min(90, Number(e.target.value) || 1),
                          ),
                        )
                      }
                      aria-invalid={Boolean(fieldErrors.maxBorrowDays)}
                    />
                  </div>
                </div>
                {fieldErrors.maxBorrowDays ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.maxBorrowDays}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="item-deposit-note"
                    className="text-sm font-medium text-foreground"
                  >
                    Teslim &amp; Özen Notu{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      (İsteğe bağlı)
                    </span>
                  </label>
                  <span className="text-xs text-muted-foreground">
                    {depositNote.length}/280
                  </span>
                </div>
                <Textarea
                  id="item-deposit-note"
                  rows={3}
                  maxLength={280}
                  value={depositNote}
                  onChange={(e) => setDepositNote(e.target.value)}
                  placeholder="Örn: Hafta içi akşam 18:30 sonrası mahalle meydanında teslim edebilirim. Lütfen kullandıktan sonra tozunu silerek çantasıyla iade edin."
                  aria-invalid={Boolean(fieldErrors.depositNote)}
                />
                {fieldErrors.depositNote ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.depositNote}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Güvenliğiniz için burada açık ev veya daire numarası
                    yazmayın; teslim yeri detayları onay sonrası özel mesajda
                    konuşulur.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft aria-hidden="true" />
                  <span>1. Adıma Dön</span>
                </Button>

                <Button type="button" onClick={validateStep2AndAdvance}>
                  <span>3. Adıma Geç: Yaklaşık Konum</span>
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Yaklaşık Konum &amp; İlanı Yayınla
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Tam ev adresiniz hiçbir zaman saklanmaz; yalnızca ~500m
                  bulanıklaştırılmış mahalle bölgesi kullanılır.
                </p>
              </div>

              <div className="rounded-2xl border border-status-success-border bg-status-success-bg/75 p-4 text-xs leading-relaxed text-status-success-fg">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      Gizlilik Korumalı Mahalle Çemberi (~{radiusMeters}m)
                    </p>
                    <p className="mt-0.5">
                      Koordinatlar otomatik olarak ~{radiusMeters}m ızgara
                      merkezine yuvarlanır ve herkese açık API yanıtlarında asla
                      döndürülmez.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Hızlı Mahalle / Kampüs Seçimi
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDetectBrowserApproximateLocation}
                  >
                    <LocateFixed aria-hidden="true" />
                    <span>Yaklaşık Konumumu Algıla (~{radiusMeters}m)</span>
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {NEIGHBORHOOD_PRESETS.map((preset) => {
                    const selected =
                      cityName === preset.cityName &&
                      districtName === preset.districtName &&
                      neighborhoodName === preset.neighborhoodName;

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyNeighborhoodPreset(preset.id)}
                        className={cn(
                          "min-h-11 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-surface text-foreground hover:bg-surface-muted",
                        )}
                      >
                        {preset.neighborhoodName} • {preset.districtName}
                      </button>
                    );
                  })}
                </div>

                {geoStatus ? (
                  <p
                    role="status"
                    className="text-xs font-medium text-status-info-fg"
                  >
                    {geoStatus}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="item-city"
                    className="block text-sm font-medium text-foreground"
                  >
                    Şehir
                  </label>
                  <Input
                    id="item-city"
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.cityName)}
                  />
                  {fieldErrors.cityName ? (
                    <p role="alert" className="text-xs text-status-danger-fg">
                      {fieldErrors.cityName}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="item-district"
                    className="block text-sm font-medium text-foreground"
                  >
                    İlçe / Semt
                  </label>
                  <Input
                    id="item-district"
                    value={districtName}
                    onChange={(e) => setDistrictName(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.districtName)}
                  />
                  {fieldErrors.districtName ? (
                    <p role="alert" className="text-xs text-status-danger-fg">
                      {fieldErrors.districtName}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="item-neighborhood"
                    className="block text-sm font-medium text-foreground"
                  >
                    Mahalle veya Kampüs
                  </label>
                  <Input
                    id="item-neighborhood"
                    value={neighborhoodName}
                    onChange={(e) => setNeighborhoodName(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.neighborhoodName)}
                  />
                  {fieldErrors.neighborhoodName ? (
                    <p role="alert" className="text-xs text-status-danger-fg">
                      {fieldErrors.neighborhoodName}
                    </p>
                  ) : null}
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-foreground">
                  Gizlilik Bulanıklaştırma Yarıçapı
                </legend>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {PRIVACY_RADIUS_OPTIONS.map((opt) => {
                    const active = radiusMeters === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setRadiusMeters(opt.value);
                          const reblurred = blurCoordinates(
                            approxCenter,
                            opt.value,
                          );
                          setApproxCenter({
                            lat: reblurred.approxLat,
                            lng: reblurred.approxLng,
                          });
                        }}
                        className={cn(
                          "flex min-h-14 flex-col justify-center rounded-xl border p-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                          active
                            ? "border-primary bg-surface shadow-2xs"
                            : "border-border bg-surface-muted/50 hover:bg-surface-muted",
                        )}
                      >
                        <span className="text-xs font-semibold text-foreground">
                          {opt.label}
                        </span>
                        <span className="mt-0.5 text-[11px] text-muted-foreground">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Yayın Öncesi Özet Kartı */}
              <div className="space-y-2 rounded-2xl border border-border bg-surface-muted/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                    İlan Yayın Özeti
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="info">
                      {ITEM_CATEGORY_LABELS[category]}
                    </Badge>
                    <Badge variant="success">
                      {ITEM_SHARING_TYPE_BADGES[sharingType].label}
                    </Badge>
                    <Badge variant="neutral">Maks. {maxBorrowDays} gün</Badge>
                  </div>
                </div>
                <p className="text-base font-bold text-foreground">
                  <SafeUserText
                    text={title || "Başlıksız Eşya"}
                    allowNewlines={false}
                    maxLength={140}
                  />
                </p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    Komşulara Görünecek Konum:{" "}
                  </span>
                  <span>{previewLocationLabel}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setStep(2)}
                >
                  <ArrowLeft aria-hidden="true" />
                  <span>2. Adıma Dön</span>
                </Button>

                <Button type="submit" size="lg" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden="true" />
                      <span>
                        {mode === "edit"
                          ? "Güncelleniyor..."
                          : "Yayınlanıyor..."}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles aria-hidden="true" />
                      <span>
                        {mode === "edit"
                          ? "Değişiklikleri Kaydet"
                          : "Eşyayı Mahallede Yayınla"}
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : null}
        </form>
      </Card>
    </div>
  );
}
