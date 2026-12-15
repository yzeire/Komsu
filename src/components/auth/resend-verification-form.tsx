"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, MailCheck, RefreshCw } from "lucide-react";
import { resendVerificationEmailPayload } from "@/app/actions/auth-actions";

interface ResendVerificationFormProps {
  initialEmail?: string;
  devVerificationToken?: string;
}

export function ResendVerificationForm({
  initialEmail = "",
  devVerificationToken,
}: ResendVerificationFormProps) {
  const [email, setEmail] = useState(initialEmail);
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  function handleResend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await resendVerificationEmailPayload({ email });
      setFeedback({ ok: result.ok, text: result.message });
    });
  }

  return (
    <div className="space-y-4">
      {devVerificationToken ? (
        <div className="rounded-xl border border-status-info-border bg-status-info-bg p-4 text-xs text-status-info-fg">
          <p className="font-semibold">
            Geliştirme Ortamı Hızlı Doğrulama Bağlantısı
          </p>
          <p className="mt-1 leading-relaxed">
            Bulut SMTP yapılandırılmadığında e-posta doğrulamasını tek tıkla
            tamamlayıp 2 adımlı mahalle kurulumuna geçebilirsiniz:
          </p>
          <Link
            href={`/api/auth/callback?local_verify_token=${encodeURIComponent(devVerificationToken)}&next=/onboarding`}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95"
          >
            <MailCheck className="h-4 w-4" aria-hidden="true" />
            <span>E-postamı Doğrula ve Devam Et</span>
          </Link>
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.ok ? "status" : "alert"}
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
            feedback.ok
              ? "border-status-success-border bg-status-success-bg text-status-success-fg"
              : "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
          }`}
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <form onSubmit={handleResend} className="space-y-3">
        <div className="space-y-1.5">
          <label
            htmlFor="verify-email"
            className="block text-sm font-medium text-foreground"
          >
            Doğrulama E-postası Gönderilecek Adres
          </label>
          <input
            id="verify-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ayse@mahalle.com"
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
          />
        </div>

        <button
          type="submit"
          disabled={isPending || !email.trim()}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Gönderiliyor...</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Doğrulama E-postasını Tekrar Gönder</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
