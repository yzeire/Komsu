"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LocateFixed,
  Loader2,
  MapPin,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  completeOnboardingAction,
  updateProfileAction,
} from "@/app/actions/profile-actions";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
  formatPublicNeighborhoodLabel,
  NEIGHBORHOOD_PRESETS,
} from "@/lib/security/location-privacy";
import {
  completeOnboardingSchema,
  onboardingStep1Schema,
  validateWithZod,
} from "@/lib/validations";

export interface OnboardingWizardInitialValues {
  fullName: string;
  displayName: string;
  bio: string;
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  radiusMeters: number;
}

interface OnboardingWizardProps {
  mode?: "onboarding" | "edit";
  initialValues: OnboardingWizardInitialValues;
}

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
    label: "~1000m Kampüs / Geniş Mahalle",
    hint: "Yurt, site ve kampüs yerleşkeleri için",
  },
] as const;

export function OnboardingWizard({
  mode = "onboarding",
  initialValues,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState(initialValues.fullName);
  const [displayName, setDisplayName] = useState(initialValues.displayName);
  const [bio, setBio] = useState(initialValues.bio);

  const [cityName, setCityName] = useState(
    initialValues.cityName || "İstanbul",
  );
  const [districtName, setDistrictName] = useState(
    initialValues.districtName || "Kadıköy",
  );
  const [neighborhoodName, setNeighborhoodName] = useState(
    initialValues.neighborhoodName || "Caferağa",
  );
  const [radiusMeters, setRadiusMeters] = useState(
    initialValues.radiusMeters || DEFAULT_PRIVACY_RADIUS_METERS,
  );
  // İstemcide dahi yalnızca ~500m bulanıklaştırılmış mahalle merkezi tutulur
  const [approxCenter, setApproxCenter] = useState(() => {
    const initialBlurred = blurCoordinates(
      { lat: 40.9879, lng: 29.0268 },
      initialValues.radiusMeters || DEFAULT_PRIVACY_RADIUS_METERS,
    );
    return {
      lat: initialBlurred.approxLat,
      lng: initialBlurred.approxLng,
    };
  });
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);

  function goToStep2() {
    setFeedback(null);
    const check = validateWithZod(onboardingStep1Schema, {
      fullName,
      displayName,
      bio: bio || undefined,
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
      return;
    }

    setFieldErrors({});
    setStep(2);
  }

  function applyPreset(presetId: string) {
    const found = NEIGHBORHOOD_PRESETS.find((p) => p.id === presetId);
    if (!found) {
      return;
    }
    const blurred = blurCoordinates(found.center, radiusMeters);
    setCityName(found.cityName);
    setDistrictName(found.districtName);
    setNeighborhoodName(found.neighborhoodName);
    setApproxCenter({ lat: blurred.approxLat, lng: blurred.approxLng });
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.cityName;
      delete next.districtName;
      delete next.neighborhoodName;
      return next;
    });
    setGeoStatus(
      `${found.neighborhoodName} (${found.districtName}) için ~${radiusMeters}m mahalle merkezi seçildi.`,
    );
  }

  function handleDetectBrowserApproximateLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus(
        "Tarayıcınız konum servisini desteklemiyor. Mahallenizi listeden veya elle seçebilirsiniz.",
      );
      return;
    }

    setGeoStatus("Yaklaşık mahalle hücreniz hesaplanıyor...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Kesin GPS verisi anında ~500m hücre merkezine yuvarlanır, ham koordinat saklanmaz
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
          "Konum izni verilmedi. Sorun değil; mahalle ve ilçe adını yazarak devam edebilirsiniz.",
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }

  function handleFinalSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    const payload = {
      fullName,
      displayName,
      bio: bio || undefined,
      cityName,
      districtName,
      neighborhoodName,
      location: {
        lat: approxCenter.lat,
        lng: approxCenter.lng,
        radiusMeters,
      },
    };

    const check = validateWithZod(completeOnboardingSchema, payload);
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
      const actionFn =
        mode === "edit" ? updateProfileAction : completeOnboardingAction;
      const result = await actionFn(payload);

      if (!result.ok) {
        if (result.fieldErrors) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(result.fieldErrors)) {
            if (msgs[0]) {
              mapped[k] = msgs[0];
            }
          }
          setFieldErrors(mapped);
        }
        setFeedback({ tone: "danger", text: result.message });
        if (result.redirectTo) {
          router.push(result.redirectTo);
        }
        return;
      }

      setFeedback({ tone: "success", text: result.message });
      router.push(result.redirectTo ?? "/profil");
      router.refresh();
    });
  }

  const previewLabel = formatPublicNeighborhoodLabel({
    neighborhoodName,
    districtName,
    cityName,
    approxRadiusMeters: radiusMeters,
  });

  return (
    <div className="space-y-6">
      {/* 2 Adımlı İlerleme Çubuğu */}
      <ol
        aria-label="Profil tamamlama adımları"
        className="grid grid-cols-2 gap-3"
      >
        {[
          {
            num: 1 as const,
            title: "1. Komşu Profili",
            subtitle: "Görünen ad ve kısa tanıtım",
            icon: UserCheck,
          },
          {
            num: 2 as const,
            title: "2. Mahalle & Gizlilik",
            subtitle: "~500m yaklaşık bölge seçimi",
            icon: MapPin,
          },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = step === item.num;
          const isCompleted = step > item.num;

          return (
            <li key={item.num}>
              <button
                type="button"
                onClick={() => {
                  if (item.num === 1) {
                    setStep(1);
                  } else {
                    goToStep2();
                  }
                }}
                aria-current={isActive ? "step" : undefined}
                className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary ${
                  isActive
                    ? "border-primary bg-surface shadow-xs"
                    : isCompleted
                      ? "border-status-success-border bg-status-success-bg/60"
                      : "border-border bg-surface-muted/60"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : isCompleted
                        ? "bg-status-success-bg text-status-success-fg"
                        : "bg-surface text-muted-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>

      {feedback ? (
        <div
          role={feedback.tone === "danger" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm font-medium ${
            feedback.tone === "danger"
              ? "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
              : "border-status-success-border bg-status-success-bg text-status-success-fg"
          }`}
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

      <form onSubmit={handleFinalSubmit} noValidate className="space-y-5">
        {step === 1 ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="ob-fullname"
                  className="block text-sm font-medium text-foreground"
                >
                  Ad Soyad{" "}
                  <span className="text-xs text-muted-foreground">
                    (Sadece siz görürsünüz)
                  </span>
                </label>
                <input
                  id="ob-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ayşe Yılmaz"
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary ${
                    fieldErrors.fullName
                      ? "border-status-danger-fg"
                      : "border-border"
                  }`}
                />
                {fieldErrors.fullName ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ob-displayname"
                  className="block text-sm font-medium text-foreground"
                >
                  Komşulara Görünecek Ad
                </label>
                <input
                  id="ob-displayname"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ayşe Y."
                  aria-invalid={Boolean(fieldErrors.displayName)}
                  className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary ${
                    fieldErrors.displayName
                      ? "border-status-danger-fg"
                      : "border-border"
                  }`}
                />
                {fieldErrors.displayName ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.displayName}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ob-bio"
                  className="block text-sm font-medium text-foreground"
                >
                  Kısa Komşu Tanıtımı{" "}
                  <span className="text-xs text-muted-foreground">
                    (İsteğe bağlı)
                  </span>
                </label>
                <span className="text-xs text-muted-foreground">
                  {bio.length}/500
                </span>
              </div>
              <textarea
                id="ob-bio"
                rows={3}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Örn: Hafta sonları tamirat ve kamp işleriyle ilgileniyorum. Matkap, merdiven ve çadır gibi eşyalarımı mahalleyle paylaşabilirim."
                aria-invalid={Boolean(fieldErrors.bio)}
                className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary ${
                  fieldErrors.bio ? "border-status-danger-fg" : "border-border"
                }`}
              />
              {fieldErrors.bio ? (
                <p role="alert" className="text-xs text-status-danger-fg">
                  {fieldErrors.bio}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Güvenliğiniz için tanıtım yazısında sokak, apartman veya daire
                  numarası belirtmeyin.
                </p>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={goToStep2}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>2. Adıma Geç: Mahalle Seçimi</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border border-status-success-border bg-status-success-bg/70 p-4 text-xs leading-relaxed text-status-success-fg">
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    Tam Ev Adresiniz Asla İstenmez ve Saklanmaz
                  </p>
                  <p className="mt-0.5">
                    KOMŞU yalnızca mahalle/kampüs adınızı ve ~{radiusMeters}m
                    yarıçaplı bulanıklaştırılmış ızgara merkezini kaydeder.
                    Sokak, bina veya kapı numarası girişi güvenlik filtresi
                    tarafından otomatik engellenir.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Hızlı Mahalle / Kampüs Seçimi
                </span>
                <button
                  type="button"
                  onClick={handleDetectBrowserApproximateLocation}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-primary transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Yaklaşık Konumumu Algıla (~{radiusMeters}m)</span>
                </button>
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
                      onClick={() => applyPreset(preset.id)}
                      className={`min-h-11 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-surface text-foreground hover:bg-surface-muted"
                      }`}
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
                  htmlFor="ob-city"
                  className="block text-sm font-medium text-foreground"
                >
                  Şehir
                </label>
                <input
                  id="ob-city"
                  type="text"
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  placeholder="İstanbul"
                  aria-invalid={Boolean(fieldErrors.cityName)}
                  className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary ${
                    fieldErrors.cityName
                      ? "border-status-danger-fg"
                      : "border-border"
                  }`}
                />
                {fieldErrors.cityName ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.cityName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ob-district"
                  className="block text-sm font-medium text-foreground"
                >
                  İlçe / Semt
                </label>
                <input
                  id="ob-district"
                  type="text"
                  value={districtName}
                  onChange={(e) => setDistrictName(e.target.value)}
                  placeholder="Kadıköy"
                  aria-invalid={Boolean(fieldErrors.districtName)}
                  className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary ${
                    fieldErrors.districtName
                      ? "border-status-danger-fg"
                      : "border-border"
                  }`}
                />
                {fieldErrors.districtName ? (
                  <p role="alert" className="text-xs text-status-danger-fg">
                    {fieldErrors.districtName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ob-neighborhood"
                  className="block text-sm font-medium text-foreground"
                >
                  Mahalle veya Kampüs
                </label>
                <input
                  id="ob-neighborhood"
                  type="text"
                  value={neighborhoodName}
                  onChange={(e) => setNeighborhoodName(e.target.value)}
                  placeholder="Caferağa"
                  aria-invalid={Boolean(fieldErrors.neighborhoodName)}
                  className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary ${
                    fieldErrors.neighborhoodName
                      ? "border-status-danger-fg"
                      : "border-border"
                  }`}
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
                Konum Bulanıklaştırma Yarıçapı
              </legend>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {PRIVACY_RADIUS_OPTIONS.map((opt) => {
                  const active = radiusMeters === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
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
                      aria-pressed={active}
                      className={`flex min-h-14 flex-col justify-center rounded-xl border p-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary ${
                        active
                          ? "border-primary bg-surface shadow-2xs"
                          : "border-border bg-surface-muted/50 hover:bg-surface-muted"
                      }`}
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

            <div className="rounded-xl border border-border bg-surface-muted/70 p-3.5 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                Komşulara Görünecek Konum Önizlemesi:{" "}
              </span>
              <span>{previewLabel}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={isPending}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Önceki Adım</span>
              </button>

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
              >
                {isPending ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Kaydediliyor...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {mode === "edit"
                        ? "Değişiklikleri Kaydet"
                        : "Mahalle Profilimi Tamamla"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
