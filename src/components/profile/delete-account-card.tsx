"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { deleteOwnAccountAction } from "@/app/actions/profile-actions";
import {
  ACCOUNT_DELETE_CONFIRMATION_PHRASE,
  deleteAccountFormSchema,
  validateWithZod,
} from "@/lib/validations";

export function DeleteAccountCard() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmationText, setConfirmationText] = useState("");
  const [acknowledgeIrreversible, setAcknowledgeIrreversible] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleDeleteSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    const parsed = validateWithZod(deleteAccountFormSchema, {
      confirmationText,
      acknowledgeIrreversible,
    });

    if (!parsed.ok) {
      setErrorMessage(parsed.message);
      return;
    }

    startTransition(async () => {
      const result = await deleteOwnAccountAction(parsed.data);
      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }
      router.push(result.redirectTo ?? "/giris?hesapSilindi=1");
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="delete-account-heading"
      className="rounded-2xl border border-status-danger-border bg-status-danger-bg/40 p-6"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-status-danger-bg text-status-danger-fg"
        >
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div>
          <h2
            id="delete-account-heading"
            className="text-lg font-bold text-status-danger-fg"
          >
            Hesabı ve Kişisel Verileri Kalıcı Olarak Sil
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground">
            6698 sayılı KVKK Madde 7 ve Madde 11 kapsamında hesabınızı
            sildiğinizde; kullanıcı profiliniz, paylaştığınız eşyalar, ödünç
            talepleriniz ve mesaj geçmişiniz geri döndürülemez biçimde kalıcı
            olarak kaldırılır ve aktif oturumunuz kapatılır.
          </p>
        </div>
      </div>

      {errorMessage ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-status-danger-border bg-status-danger-bg p-3 text-xs font-semibold text-status-danger-fg"
        >
          {errorMessage}
        </p>
      ) : null}

      <form onSubmit={handleDeleteSubmit} noValidate className="mt-5 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="delete-confirm-phrase"
            className="block text-xs font-semibold text-foreground"
          >
            Onaylamak için aşağıdaki kutuya{" "}
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-status-danger-fg">
              {ACCOUNT_DELETE_CONFIRMATION_PHRASE}
            </code>{" "}
            yazın:
          </label>
          <input
            id="delete-confirm-phrase"
            type="text"
            value={confirmationText}
            onChange={(e) => setConfirmationText(e.target.value)}
            placeholder={ACCOUNT_DELETE_CONFIRMATION_PHRASE}
            disabled={isPending}
            className="min-h-11 w-full max-w-sm rounded-xl border border-status-danger-border bg-surface px-3.5 py-2 text-sm font-mono text-foreground focus-visible:outline-2 focus-visible:outline-status-danger-fg"
          />
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs font-medium text-foreground">
          <input
            type="checkbox"
            checked={acknowledgeIrreversible}
            onChange={(e) => setAcknowledgeIrreversible(e.target.checked)}
            disabled={isPending}
            className="h-5 w-5 shrink-0 rounded border-border accent-primary"
          />
          <span>
            Hesabımın ve ilişkili tüm paylaşım kayıtlarımın kalıcı olarak
            silineceğini anlıyor ve onaylıyorum.
          </span>
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-status-danger-border bg-status-danger-bg px-5 py-2.5 text-sm font-semibold text-status-danger-fg transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-status-danger-fg disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Hesabınız siliniyor...</span>
            </>
          ) : (
            <>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Hesabımı Kalıcı Olarak Sil</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
}
