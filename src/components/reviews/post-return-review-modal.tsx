"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Sparkles, Star } from "lucide-react";
import { submitBorrowReviewAction } from "@/app/actions/review-actions";
import { StarRatingInput } from "@/components/reviews/star-rating-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SafeUserText } from "@/components/ui/safe-text";

export interface PostReturnReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  borrowRequestId: string;
  itemTitle: string;
  counterpartDisplayName: string;
  onSubmitted?: () => void;
}

/**
 * İade tamamlandığında nazikçe açılan, 3 saniyede (tek dokunuşla) tamamlanabilir
 * iki taraflı komşuluk değerlendirme modalı.
 */
export function PostReturnReviewModal({
  open,
  onOpenChange,
  borrowRequestId,
  itemTitle,
  counterpartDisplayName,
  onSubmitted,
}: PostReturnReviewModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rating, setRating] = useState<number>(5);
  const [isOnTime, setIsOnTime] = useState<boolean>(true);
  const [isItemClean, setIsItemClean] = useState<boolean>(true);
  const [comment, setComment] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    startTransition(async () => {
      const result = await submitBorrowReviewAction({
        borrowRequestId,
        rating,
        isOnTime,
        isItemClean,
        comment: comment.trim() || undefined,
      });

      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }

      setSubmittedMessage(result.message);
      onSubmitted?.();
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-status-success-bg px-3 py-1 text-xs font-semibold text-status-success-fg">
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Paylaşım Tamamlandı</span>
          </div>
          <DialogTitle>
            <SafeUserText
              text={counterpartDisplayName}
              allowNewlines={false}
              maxLength={60}
            />{" "}
            ile paylaşım nasıldı?
          </DialogTitle>
          <DialogDescription>
            &ldquo;
            <SafeUserText
              text={itemTitle}
              allowNewlines={false}
              maxLength={100}
            />
            &rdquo; paylaşımını birkaç saniyede puanlayarak mahalle güvenine
            katkıda bulunun.
          </DialogDescription>
        </DialogHeader>

        {submittedMessage ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-success-bg text-status-success-fg">
              <Check className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              {submittedMessage}
            </p>
            <DialogFooter>
              <Button
                type="button"
                className="w-full"
                onClick={() => onOpenChange(false)}
              >
                Harika, Kapat
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-2xl border border-border bg-surface-muted/50 py-3">
              <StarRatingInput
                value={rating}
                onChange={setRating}
                disabled={isPending}
                label={`${counterpartDisplayName} için yıldız puanı`}
              />
            </div>

            {/* 1 dokunuşluk hızlı güven etiketleri */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={isOnTime}
                disabled={isPending}
                onClick={() => setIsOnTime((prev) => !prev)}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring ${
                  isOnTime
                    ? "border-status-success-border bg-status-success-bg text-status-success-fg"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted"
                }`}
              >
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Zamanında teslim</span>
              </button>

              <button
                type="button"
                aria-pressed={isItemClean}
                disabled={isPending}
                onClick={() => setIsItemClean((prev) => !prev)}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring ${
                  isItemClean
                    ? "border-status-success-border bg-status-success-bg text-status-success-fg"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted"
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Temiz ve sağlam</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`review-comment-${borrowRequestId}`}
                className="text-xs font-semibold text-foreground"
              >
                Kısa Teşekkür Notu (İsteğe Bağlı)
              </label>
              <textarea
                id={`review-comment-${borrowRequestId}`}
                rows={2}
                maxLength={500}
                value={comment}
                disabled={isPending}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Örn: Çok nazik ve dakik bir komşu, eşyayı tertemiz teslim etti."
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </div>

            {errorMsg ? (
              <p
                role="alert"
                className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
              >
                {errorMsg}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                Sonra
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Kaydediliyor..." : "Puanı Gönder"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
