"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { signUpWithEmailPayload } from "@/app/actions/auth-actions";
import { PasswordInput } from "@/components/auth/password-input";
import {
  emailInputSchema,
  signUpFormSchema,
  strongPasswordSchema,
  validateWithZod,
} from "@/lib/validations";

export function SignUpForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [fullName, setFullName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [explicitConsent, setExplicitConsent] = useState(false);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);

  function setSingleError(key: string, message?: string) {
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (!message) {
        delete next[key];
      } else {
        next[key] = message;
      }
      return next;
    });
  }

  function validateField(
    key: "fullName" | "displayName" | "email" | "password",
    val: string,
  ) {
    if (key === "email") {
      const res = emailInputSchema.safeParse(val);
      setSingleError(
        key,
        res.success ? undefined : res.error.issues[0]?.message,
      );
      return;
    }
    if (key === "password") {
      const res = strongPasswordSchema.safeParse(val);
      setSingleError(
        key,
        res.success ? undefined : res.error.issues[0]?.message,
      );
      return;
    }
    if (key === "fullName") {
      const res = signUpFormSchema.shape.fullName.safeParse(val);
      setSingleError(
        key,
        res.success ? undefined : res.error.issues[0]?.message,
      );
      return;
    }
    if (key === "displayName") {
      const res = signUpFormSchema.shape.displayName.safeParse(val);
      setSingleError(
        key,
        res.success ? undefined : res.error.issues[0]?.message,
      );
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    const check = validateWithZod(signUpFormSchema, {
      fullName,
      displayName,
      email,
      password,
      kvkkAccepted,
      explicitConsent,
    });

    if (!check.ok) {
      setTouched({
        fullName: true,
        displayName: true,
        email: true,
        password: true,
        kvkkAccepted: true,
        explicitConsent: true,
      });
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
      const result = await signUpWithEmailPayload({
        fullName,
        displayName,
        email,
        password,
        kvkkAccepted,
        explicitConsent,
      });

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
        return;
      }

      setFeedback({ tone: "success", text: result.message });
      router.push(result.redirectTo ?? "/eposta-dogrulama");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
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

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="signup-fullname"
              className="block text-sm font-medium text-foreground"
            >
              Ad Soyad{" "}
              <span className="text-xs text-muted-foreground">
                (Gizli tutulur)
              </span>
            </label>
            <input
              id="signup-fullname"
              name="fullName"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => {
                const val = e.target.value;
                setFullName(val);
                if (!displayName && val.trim().length >= 2) {
                  const parts = val.trim().split(/\s+/);
                  if (parts.length >= 2) {
                    const suggested = `${parts[0]} ${parts[parts.length - 1]?.[0]?.toUpperCase() ?? ""}.`;
                    setDisplayName(suggested);
                  }
                }
                if (touched.fullName) {
                  validateField("fullName", val);
                }
              }}
              onBlur={() => {
                setTouched((prev) => ({ ...prev, fullName: true }));
                validateField("fullName", fullName);
              }}
              placeholder="Ayşe Yılmaz"
              disabled={isPending}
              aria-invalid={Boolean(fieldErrors.fullName)}
              aria-describedby={
                fieldErrors.fullName ? "signup-fullname-error" : undefined
              }
              className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                fieldErrors.fullName
                  ? "border-status-danger-fg"
                  : "border-border"
              }`}
            />
            {fieldErrors.fullName ? (
              <p
                id="signup-fullname-error"
                role="alert"
                className="text-xs font-medium text-status-danger-fg"
              >
                {fieldErrors.fullName}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-displayname"
              className="block text-sm font-medium text-foreground"
            >
              Komşu Görünen Adı
            </label>
            <input
              id="signup-displayname"
              name="displayName"
              type="text"
              value={displayName}
              onChange={(e) => {
                const val = e.target.value;
                setDisplayName(val);
                if (touched.displayName) {
                  validateField("displayName", val);
                }
              }}
              onBlur={() => {
                setTouched((prev) => ({ ...prev, displayName: true }));
                validateField("displayName", displayName);
              }}
              placeholder="Ayşe Y."
              disabled={isPending}
              aria-invalid={Boolean(fieldErrors.displayName)}
              aria-describedby={
                fieldErrors.displayName ? "signup-displayname-error" : undefined
              }
              className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                fieldErrors.displayName
                  ? "border-status-danger-fg"
                  : "border-border"
              }`}
            />
            {fieldErrors.displayName ? (
              <p
                id="signup-displayname-error"
                role="alert"
                className="text-xs font-medium text-status-danger-fg"
              >
                {fieldErrors.displayName}
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="signup-email"
            className="block text-sm font-medium text-foreground"
          >
            E-posta Adresi
          </label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              const val = e.target.value;
              setEmail(val);
              if (touched.email) {
                validateField("email", val);
              }
            }}
            onBlur={() => {
              setTouched((prev) => ({ ...prev, email: true }));
              validateField("email", email);
            }}
            placeholder="ayse@mahalle.com"
            disabled={isPending}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={
              fieldErrors.email ? "signup-email-error" : undefined
            }
            className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
              fieldErrors.email ? "border-status-danger-fg" : "border-border"
            }`}
          />
          {fieldErrors.email ? (
            <p
              id="signup-email-error"
              role="alert"
              className="text-xs font-medium text-status-danger-fg"
            >
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <PasswordInput
          id="signup-password"
          name="password"
          label="Şifre Oluştur"
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (touched.password) {
              validateField("password", val);
            }
          }}
          onBlur={() => {
            setTouched((prev) => ({ ...prev, password: true }));
            validateField("password", password);
          }}
          autoComplete="new-password"
          showStrengthRules
          error={fieldErrors.password}
          disabled={isPending}
        />

        <div className="space-y-3 rounded-xl border border-border bg-surface-muted/70 p-3.5">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-xs leading-relaxed text-foreground">
            <input
              type="checkbox"
              name="kvkkAccepted"
              checked={kvkkAccepted}
              onChange={(e) => {
                setKvkkAccepted(e.target.checked);
                if (e.target.checked) {
                  setSingleError("kvkkAccepted", undefined);
                }
              }}
              aria-invalid={Boolean(fieldErrors.kvkkAccepted)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
            />
            <span>
              <Link
                href="/kvkk"
                target="_blank"
                className="font-semibold text-primary underline underline-offset-2"
              >
                6698 Sayılı KVKK Aydınlatma Metni
              </Link>
              &apos;ni okudum ve kişisel verilerimin işlenme şartları hakkında
              bilgilendirildim.
            </span>
          </label>
          {fieldErrors.kvkkAccepted ? (
            <p
              role="alert"
              className="text-xs font-medium text-status-danger-fg"
            >
              {fieldErrors.kvkkAccepted}
            </p>
          ) : null}

          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-xs leading-relaxed text-foreground">
            <input
              type="checkbox"
              name="explicitConsent"
              checked={explicitConsent}
              onChange={(e) => {
                setExplicitConsent(e.target.checked);
                if (e.target.checked) {
                  setSingleError("explicitConsent", undefined);
                }
              }}
              aria-invalid={Boolean(fieldErrors.explicitConsent)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-border accent-primary"
            />
            <span>
              Tam ev adresim saklanmaksızın, yalnızca{" "}
              <strong>~500m bulanıklaştırılmış mahalle konumumun</strong> ve
              komşu güven profilimin yakın çevredeki eşya paylaşımları için
              işlenmesine <strong>açık rıza</strong> veriyorum.
            </span>
          </label>
          {fieldErrors.explicitConsent ? (
            <p
              role="alert"
              className="text-xs font-medium text-status-danger-fg"
            >
              {fieldErrors.explicitConsent}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Hesabınız oluşturuluyor...</span>
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Mahalle Hesabımı Oluştur</span>
            </>
          )}
        </button>
      </form>

      <p className="pt-1 text-center text-sm text-muted-foreground">
        Zaten hesabın var mı?{" "}
        <Link
          href="/giris"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Giriş yap
        </Link>
      </p>
    </div>
  );
}
