"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, PauseCircle, Pencil, PlayCircle, Trash2 } from "lucide-react";
import {
  deleteItemAction,
  toggleItemAvailabilityAction,
} from "@/app/actions/item-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SafeUserText } from "@/components/ui/safe-text";
import { useToast } from "@/components/ui/toast";
import type { ItemStatusValue } from "@/lib/validations/enums";

export interface ItemOwnerControlsProps {
  itemId: string;
  itemTitle: string;
  currentStatus: ItemStatusValue;
  compact?: boolean;
  redirectOnDelete?: boolean;
}

export function ItemOwnerControls({
  itemId,
  itemTitle,
  currentStatus,
  compact = false,
  redirectOnDelete = false,
}: ItemOwnerControlsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [status, setStatus] = useState<ItemStatusValue>(currentStatus);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isToggling, startToggleTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();

  const isLockedByBorrow = status === "BORROWED" || status === "RESERVED";
  const isPaused = status === "PAUSED";

  function handleToggleAvailability() {
    const nextStatus = isPaused ? "AVAILABLE" : "PAUSED";
    const previous = status;
    setStatus(nextStatus);

    startToggleTransition(async () => {
      const result = await toggleItemAvailabilityAction({
        itemId,
        nextStatus,
      });

      if (!result.ok) {
        setStatus(previous);
        toast({
          tone: "danger",
          title: "Durum güncellenemedi",
          description: result.message,
        });
        return;
      }

      toast({
        tone: nextStatus === "AVAILABLE" ? "success" : "info",
        title:
          nextStatus === "AVAILABLE"
            ? "Paylaşıma Açıldı"
            : "Geçici Olarak Duraklatıldı",
        description: result.message,
      });
      router.refresh();
    });
  }

  function handleConfirmDelete() {
    startDeleteTransition(async () => {
      const result = await deleteItemAction({ itemId });

      if (!result.ok) {
        toast({
          tone: "danger",
          title: "İlan silinemedi",
          description: result.message,
        });
        return;
      }

      setConfirmOpen(false);
      toast({
        tone: "success",
        title: "İlan kaldırıldı",
        description: result.message,
      });

      if (redirectOnDelete) {
        router.push(result.redirectTo ?? "/profil");
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild variant="outline" size={compact ? "sm" : "default"}>
        <Link href={`/ilan/${itemId}/duzenle`}>
          <Pencil aria-hidden="true" />
          <span>Düzenle</span>
        </Link>
      </Button>

      <Button
        type="button"
        variant={isPaused ? "default" : "outline"}
        size={compact ? "sm" : "default"}
        disabled={isToggling || isDeleting || isLockedByBorrow}
        onClick={handleToggleAvailability}
        title={
          isLockedByBorrow
            ? "Ödünçte veya rezerve olan eşyanın durumu iade tamamlanana kadar değiştirilemez."
            : undefined
        }
      >
        {isToggling ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : isPaused ? (
          <PlayCircle aria-hidden="true" />
        ) : (
          <PauseCircle aria-hidden="true" />
        )}
        <span>{isPaused ? "Paylaşıma Aç" : "Paylaşıma Kapat"}</span>
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size={compact ? "sm" : "default"}
            disabled={isDeleting || isLockedByBorrow}
            aria-label={`${itemTitle} ilanını sil`}
            className="text-status-danger-fg hover:bg-status-danger-bg hover:text-status-danger-fg"
          >
            <Trash2 aria-hidden="true" />
            <span>Sil</span>
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eşya İlanını Sil</DialogTitle>
            <DialogDescription>
              <strong className="font-semibold text-foreground">
                <SafeUserText
                  text={itemTitle}
                  allowNewlines={false}
                  maxLength={140}
                />
              </strong>{" "}
              ilanını kalıcı olarak kaldırmak üzeresiniz. Yalnızca kısa bir
              süreliğine paylaşımı durdurmak istiyorsanız silmek yerine{" "}
              <strong>Paylaşıma Kapat</strong> seçeneğini kullanabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={isDeleting}>
                Vazgeç
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  <span>Siliniyor...</span>
                </>
              ) : (
                <>
                  <Trash2 aria-hidden="true" />
                  <span>Evet, İlanı Kalıcı Sil</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
