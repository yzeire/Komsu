"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquarePlus, Send, Star } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackCategory,
} from "@/lib/validations/feedback";

export function FeedbackButton() {
  const pathname = usePathname();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>("PILOT_EXPERIENCE");
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText(null);

    if (message.trim().length < 10) {
      setErrorText("Lütfen en az 10 karakterlik bir geri bildirim yazın.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          rating,
          message: message.trim(),
          pagePath: pathname || "/",
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: string | { message?: string };
      };

      if (!response.ok || !data.ok) {
        const errMsg =
          typeof data.error === "string"
            ? data.error
            : data.error?.message || "Geri bildirim gönderilemedi.";
        setErrorText(errMsg);
        return;
      }

      toast({
        tone: "success",
        title: "Geri bildiriminiz alındı",
        description:
          data.message ??
          "Katkınız için teşekkürler! Pilot iyileştirme listemize eklendi.",
      });
      setMessage("");
      setRating(5);
      setCategory("PILOT_EXPERIENCE");
      setOpen(false);
    } catch {
      setErrorText("Bağlantı hatası oluştu. Lütfen tekrar deneyin.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="Geri bildirim gönder"
          className="fixed right-4 bottom-20 z-30 inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-foreground shadow-md transition-all duration-150 hover:border-primary/60 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:bottom-5"
        >
          <MessageSquarePlus
            className="h-4 w-4 text-primary"
            aria-hidden="true"
          />
          <span>Geri Bildirim</span>
        </button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>KOMŞU Pilot Geri Bildirimi</DialogTitle>
          <DialogDescription>
            Mahalle deneyimini birlikte geliştirelim. Kişisel iletişim bilgisi
            (telefon/açık adres) yazmadan görüşünüzü paylaşabilirsiniz.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="feedback-category"
              className="block text-xs font-semibold text-foreground"
            >
              Konu
            </label>
            <select
              id="feedback-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              className="w-full min-h-11 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {FEEDBACK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {FEEDBACK_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-semibold text-foreground">
              Genel Memnuniyet ({rating}/5)
            </legend>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} yıldız`}
                  aria-pressed={rating >= star}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface-muted transition-colors duration-150 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Star
                    className={`h-5 w-5 ${
                      rating >= star
                        ? "fill-primary text-primary"
                        : "text-muted-foreground"
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="feedback-message"
                className="text-xs font-semibold text-foreground"
              >
                Görüşünüz veya Öneriniz
              </label>
              <span className="text-xs text-muted-foreground">
                {message.length}/1000
              </span>
            </div>
            <textarea
              id="feedback-message"
              rows={4}
              maxLength={1000}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Örn: Eşya ekleme adımında fotoğraf yükleme çok hızlıydı, filtreye mahalle seçimi de eklenebilir..."
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
            />
          </div>

          {errorText ? (
            <p
              role="alert"
              className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
            >
              {errorText}
            </p>
          ) : null}

          <DialogFooter>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-muted"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95 disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? "Gönderiliyor..." : "Gönder"}</span>
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
