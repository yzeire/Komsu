"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, LogIn } from "lucide-react";
import { signInWithEmailPayload } from "@/app/actions/auth-actions";
import { PasswordInput } from "@/components/auth/password-input";
import {
  emailInputSchema,
  loginFormSchema,
  loginPasswordSchema,
  validateWithZod,
} from "@/lib/validations";

interface LoginFormProps {
  nextPath: string;
  initialBanner?: {
    tone: "info" | "success" | "danger";
    text: string;
  } | null;
}

export function LoginForm({ nextPath, initialBanner }: LoginFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState<{
    email?: boolean;
    password?: boolean;
  }>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formFeedback, setFormFeedback] = useState<{
    tone: "success" | "danger";
    text: string;
  } | null>(null);

  function validateSingleField(field: "email" | "password", val: string) {
    const schema = field === "email" ? emailInputSchema : loginPasswordSchema;
    const res = schema.safeParse(val);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (res.success) {
        delete next[field];
      } else {
        next[field] = res.error.issues[0]?.message ?? "Geçersiz değer.";
      }
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormFeedback(null);

    const check = validateWithZod(loginFormSchema, {
      email,
      password,
      next: nextPath,
    });

    if (!check.ok) {
      setTouched({ email: true, password: true });
      setFieldErrors({
        ...(check.fieldErrors.email?.[0]
          ? { email: check.fieldErrors.email[0] }
          : {}),
        ...(check.fieldErrors.password?.[0]
          ? { password: check.fieldErrors.password[0] }
          : {}),
      });
      setFormFeedback({ tone: "danger", text: check.message });
      return;
    }

    startTransition(async () => {
      const result = await signInWithEmailPayload({
        email,
        password,
        next: nextPath,
      });

      if (!result.ok) {
        if (result.fieldErrors) {
          setFieldErrors({
            ...(result.fieldErrors.email?.[0]
              ? { email: result.fieldErrors.email[0] }
              : {}),
            ...(result.fieldErrors.password?.[0]
              ? { password: result.fieldErrors.password[0] }
              : {}),
          });
        }
        setFormFeedback({ tone: "danger", text: result.message });
        if (result.redirectTo) {
          router.push(result.redirectTo);
        }
        return;
      }

      setFormFeedback({ tone: "success", text: result.message });
      router.push(result.redirectTo ?? "/profil");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {initialBanner ? (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
            initialBanner.tone === "danger"
              ? "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
              : initialBanner.tone === "success"
                ? "border-status-success-border bg-status-success-bg text-status-success-fg"
                : "border-status-info-border bg-status-info-bg text-status-info-fg"
          }`}
        >
          {initialBanner.tone === "danger" ? (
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
          <span>{initialBanner.text}</span>
        </div>
      ) : null}

      {formFeedback ? (
        <div
          role={formFeedback.tone === "danger" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm font-medium ${
            formFeedback.tone === "danger"
              ? "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
              : "border-status-success-border bg-status-success-bg text-status-success-fg"
          }`}
        >
          {formFeedback.tone === "danger" ? (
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
          <span>{formFeedback.text}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-foreground"
          >
            E-posta Adresi
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              const nextVal = e.target.value;
              setEmail(nextVal);
              if (touched.email) {
                validateSingleField("email", nextVal);
              }
            }}
            onBlur={() => {
              setTouched((prev) => ({ ...prev, email: true }));
              validateSingleField("email", email);
            }}
            placeholder="ornek@mahalle.com"
            disabled={isPending}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={
              fieldErrors.email ? "login-email-error" : undefined
            }
            className={`min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-foreground transition-colors duration-150 placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:opacity-60 ${
              fieldErrors.email ? "border-status-danger-fg" : "border-border"
            }`}
          />
          {fieldErrors.email ? (
            <p
              id="login-email-error"
              role="alert"
              className="text-xs font-medium text-status-danger-fg"
            >
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <PasswordInput
          id="login-password"
          name="password"
          label="Şifre"
          value={password}
          onChange={(nextVal) => {
            setPassword(nextVal);
            if (touched.password) {
              validateSingleField("password", nextVal);
            }
          }}
          onBlur={() => {
            setTouched((prev) => ({ ...prev, password: true }));
            validateSingleField("password", password);
          }}
          autoComplete="current-password"
          error={fieldErrors.password}
          disabled={isPending}
        />

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Giriş yapılıyor...</span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Hesabıma Giriş Yap</span>
            </>
          )}
        </button>
      </form>

      <p className="pt-1 text-center text-sm text-muted-foreground">
        Henüz mahalle hesabın yok mu?{" "}
        <Link
          href="/kayit"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Hemen ücretsiz kayıt ol
        </Link>
      </p>
    </div>
  );
}
