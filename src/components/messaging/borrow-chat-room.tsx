"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarRange,
  Check,
  CheckCheck,
  ChevronUp,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  markThreadReadAction,
  sendMessageAction,
} from "@/app/actions/messaging-actions";
import { Button } from "@/components/ui/button";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatTurkishDateShort } from "@/lib/borrow/calendar-utils";
import { BORROW_REQUEST_STATUS_BADGES } from "@/lib/constants/status-badges";
import type {
  ChatMessageView,
  ChatThreadSummaryView,
} from "@/lib/messaging/messaging-service";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { QUICK_REPLY_TEMPLATES } from "@/lib/validations/messaging";

export interface BorrowChatRoomProps {
  currentUserId: string;
  currentUserDisplayName: string;
  thread: ChatThreadSummaryView;
  initialMessages: ChatMessageView[];
  initialHasMore: boolean;
  initialNextCursor: { createdAt: string; id: string } | null;
}

function formatMessageClockTr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function mergeUniqueChronological(
  existing: ChatMessageView[],
  incoming: ChatMessageView[],
): ChatMessageView[] {
  const map = new Map<string, ChatMessageView>();
  for (const m of existing) {
    map.set(m.id, m);
  }
  for (const m of incoming) {
    map.set(m.id, m);
  }
  return Array.from(map.values()).sort((a, b) => {
    const diff =
      new Date(a.createdAtIso).getTime() - new Date(b.createdAtIso).getTime();
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function BorrowChatRoom({
  currentUserId,
  currentUserDisplayName,
  thread,
  initialMessages,
  initialHasMore,
  initialNextCursor,
}: BorrowChatRoomProps) {
  const [messages, setMessages] = useState<ChatMessageView[]>(initialMessages);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [nextCursor, setNextCursor] = useState<{
    createdAt: string;
    id: string;
  } | null>(initialNextCursor);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [draft, setDraft] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [counterpartTyping, setCounterpartTyping] = useState(false);
  const [isSending, startSendTransition] = useTransition();

  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const realtimeChannelRef = useRef<
    ReturnType<NonNullable<ReturnType<typeof createSupabaseBrowserClient>>["channel"]> | null
  >(null);

  const statusMeta = BORROW_REQUEST_STATUS_BADGES[thread.requestStatus];

  const scrollToBottom = useCallback(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const triggerMarkRead = useCallback(async () => {
    const res = await markThreadReadAction({
      borrowRequestId: thread.borrowRequestId,
    });
    if (res.ok && res.readAtIso) {
      realtimeChannelRef.current?.send({
        type: "broadcast",
        event: "read",
        payload: {
          readerId: currentUserId,
          readAtIso: res.readAtIso,
        },
      });
      broadcastChannelRef.current?.postMessage({
        type: "read",
        readerId: currentUserId,
        readAtIso: res.readAtIso,
      });
    }
  }, [currentUserId, thread.borrowRequestId]);

  const showCounterpartTypingTemporarily = useCallback(() => {
    setCounterpartTyping(true);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      setCounterpartTyping(false);
    }, 3000);
  }, []);

  const fetchLatestMessages = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/messages/${thread.borrowRequestId}?limit=20`,
        { cache: "no-store" },
      );
      if (!response.ok) return;
      const json = (await response.json()) as {
        ok?: boolean;
        messages?: ChatMessageView[];
      };
      if (!json.ok || !Array.isArray(json.messages)) return;

      const incoming = json.messages;
      setMessages((prev) => mergeUniqueChronological(prev, incoming));

      const hasUnreadFromCounterpart = incoming.some(
        (m) => m.senderId !== currentUserId && m.readAtIso === null,
      );
      if (hasUnreadFromCounterpart) {
        void triggerMarkRead();
      }
    } catch {
      // Geçici ağ hatasında mevcut mesajları koru
    }
  }, [currentUserId, thread.borrowRequestId, triggerMarkRead]);

  // Sayfa açıldığında okunmamış karşı taraf mesajlarını okundu işaretle
  useEffect(() => {
    const hasUnread = initialMessages.some(
      (m) => m.senderId !== currentUserId && m.readAtIso === null,
    );
    if (hasUnread) {
      void triggerMarkRead();
    }
  }, [currentUserId, initialMessages, triggerMarkRead]);

  // Supabase Realtime aboneliği + yerel çoklu sekme BroadcastChannel / temizlik (cleanup)
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();

    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(`komsu-chat-${thread.borrowRequestId}`);
      broadcastChannelRef.current = bc;
      bc.onmessage = (event) => {
        const data = event.data as {
          type?: string;
          senderId?: string;
          readerId?: string;
          readAtIso?: string;
          chatMessage?: ChatMessageView;
        };
        if (data?.type === "typing" && data.senderId !== currentUserId) {
          showCounterpartTypingTemporarily();
        } else if (data?.type === "read" && data.readerId !== currentUserId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.senderId === currentUserId && !m.readAtIso
                ? { ...m, readAtIso: data.readAtIso ?? new Date().toISOString() }
                : m,
            ),
          );
        } else if (data?.type === "message" && data.chatMessage) {
          const msg = data.chatMessage;
          setMessages((prev) => mergeUniqueChronological(prev, [msg]));
          if (msg.senderId !== currentUserId) {
            setCounterpartTyping(false);
            void triggerMarkRead();
          }
        }
      };
    }

    let pollingTimer: ReturnType<typeof setInterval> | null = null;

    if (supabase) {
      const channel = supabase
        .channel(`chat:borrow-request:${thread.borrowRequestId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: `borrow_request_id=eq.${thread.borrowRequestId}`,
          },
          (payload) => {
            const row = payload.new as {
              id?: string;
              borrow_request_id?: string;
              sender_id?: string;
              content?: string;
              is_system_message?: boolean;
              read_at?: string | null;
              created_at?: string;
            };
            if (!row?.id || !row.sender_id || !row.content) return;

            const incoming: ChatMessageView = {
              id: row.id,
              borrowRequestId: row.borrow_request_id ?? thread.borrowRequestId,
              senderId: row.sender_id,
              senderDisplayName:
                row.sender_id === currentUserId
                  ? currentUserDisplayName
                  : thread.counterpartDisplayName,
              content: row.content,
              isSystemMessage: Boolean(row.is_system_message),
              readAtIso: row.read_at ?? null,
              createdAtIso: row.created_at ?? new Date().toISOString(),
            };

            setMessages((prev) => mergeUniqueChronological(prev, [incoming]));
            if (incoming.senderId !== currentUserId) {
              setCounterpartTyping(false);
              void triggerMarkRead();
            }
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "messages",
            filter: `borrow_request_id=eq.${thread.borrowRequestId}`,
          },
          (payload) => {
            const row = payload.new as {
              id?: string;
              read_at?: string | null;
            };
            if (!row?.id || !row.read_at) return;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === row.id ? { ...m, readAtIso: row.read_at ?? null } : m,
              ),
            );
          },
        )
        .on("broadcast", { event: "typing" }, ({ payload }) => {
          const data = payload as { senderId?: string };
          if (data?.senderId && data.senderId !== currentUserId) {
            showCounterpartTypingTemporarily();
          }
        })
        .on("broadcast", { event: "read" }, ({ payload }) => {
          const data = payload as { readerId?: string; readAtIso?: string };
          if (data?.readerId && data.readerId !== currentUserId) {
            setMessages((prev) =>
              prev.map((m) =>
                m.senderId === currentUserId && !m.readAtIso
                  ? {
                      ...m,
                      readAtIso: data.readAtIso ?? new Date().toISOString(),
                    }
                  : m,
              ),
            );
          }
        })
        .subscribe();

      realtimeChannelRef.current = channel;
    } else {
      // Yerel geliştirme modunda (Supabase anahtarı yoksa) hafif yenileme
      pollingTimer = setInterval(() => {
        void fetchLatestMessages();
      }, 4500);
    }

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (pollingTimer) {
        clearInterval(pollingTimer);
      }
      if (broadcastChannelRef.current) {
        broadcastChannelRef.current.close();
        broadcastChannelRef.current = null;
      }
      if (supabase && realtimeChannelRef.current) {
        void supabase.removeChannel(realtimeChannelRef.current);
        realtimeChannelRef.current = null;
      }
    };
  }, [
    currentUserDisplayName,
    currentUserId,
    fetchLatestMessages,
    showCounterpartTypingTemporarily,
    thread.borrowRequestId,
    thread.counterpartDisplayName,
    triggerMarkRead,
  ]);

  const emitTypingSignal = () => {
    const now = Date.now();
    if (now - lastTypingEmitRef.current < 1500) {
      return;
    }
    lastTypingEmitRef.current = now;

    realtimeChannelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: {
        senderId: currentUserId,
      },
    });
    broadcastChannelRef.current?.postMessage({
      type: "typing",
      senderId: currentUserId,
    });
  };

  const handleLoadOlderMessages = async () => {
    if (!hasMore || !nextCursor || loadingOlder) {
      return;
    }

    setLoadingOlder(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams({
        cursorCreatedAt: nextCursor.createdAt,
        cursorId: nextCursor.id,
        limit: "20",
      });
      const response = await fetch(
        `/api/messages/${thread.borrowRequestId}?${params.toString()}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        setErrorMessage("Eski mesajlar yüklenemedi. Lütfen tekrar deneyin.");
        return;
      }
      const json = (await response.json()) as {
        ok?: boolean;
        messages?: ChatMessageView[];
        hasMore?: boolean;
        nextCursor?: { createdAt: string; id: string } | null;
      };
      if (json.ok && Array.isArray(json.messages)) {
        setMessages((prev) => mergeUniqueChronological(json.messages!, prev));
        setHasMore(Boolean(json.hasMore));
        setNextCursor(json.nextCursor ?? null);
      }
    } catch {
      setErrorMessage("Eski mesajlar yüklenirken bağlantı hatası oluştu.");
    } finally {
      setLoadingOlder(false);
    }
  };

  const submitMessageText = (rawContent: string) => {
    const trimmed = rawContent.trim();
    if (!trimmed || isSending) {
      return;
    }

    setErrorMessage(null);
    setDraft("");

    startSendTransition(async () => {
      const result = await sendMessageAction({
        borrowRequestId: thread.borrowRequestId,
        content: trimmed,
      });

      if (!result.ok || !result.chatMessage) {
        setErrorMessage(result.message);
        setDraft(trimmed);
        return;
      }

      const sent = result.chatMessage;
      setMessages((prev) => mergeUniqueChronological(prev, [sent]));
      broadcastChannelRef.current?.postMessage({
        type: "message",
        chatMessage: sent,
      });
      setTimeout(scrollToBottom, 50);
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMessageText(draft);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessageText(draft);
    }
  };

  return (
    <section
      aria-label="Komşu sohbet odası"
      className="flex h-[calc(100vh-10rem)] min-h-[520px] flex-col overflow-hidden rounded-3xl border border-border bg-surface shadow-xs md:h-[calc(100vh-8.5rem)]"
    >
      {/* Sohbet Üst Başlığı */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/40 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/mesajlar"
            aria-label="Mesaj listesine dön"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/komsu/${thread.counterpartId}`}
                className="truncate text-sm font-bold text-foreground hover:text-primary sm:text-base"
              >
                <SafeUserText
                  text={thread.counterpartDisplayName}
                  allowNewlines={false}
                  maxLength={60}
                />
              </Link>
              {thread.counterpartNeighborhood ? (
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  • {thread.counterpartNeighborhood}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link
                href={`/ilan/${thread.itemId}`}
                className="max-w-52 truncate font-medium text-primary underline-offset-2 hover:underline sm:max-w-72"
              >
                <SafeUserText
                  text={thread.itemTitle}
                  allowNewlines={false}
                  maxLength={100}
                />
              </Link>
              <span className="hidden items-center gap-1 sm:inline-flex">
                <CalendarRange className="h-3 w-3" aria-hidden="true" />
                {formatTurkishDateShort(thread.startDateIso)} –{" "}
                {formatTurkishDateShort(thread.endDateIso)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge meta={statusMeta} />
          <Link
            href="/talepler"
            className="hidden min-h-9 items-center rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted sm:inline-flex"
          >
            Talep Detayı
          </Link>
        </div>
      </header>

      {/* Güvenlik Bilgilendirme Şeridi */}
      <div className="flex items-center gap-2 border-b border-border bg-status-info-bg/50 px-4 py-2 text-[11px] text-status-info-fg sm:px-5">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <p className="truncate">
          Bu sohbet yalnızca bu paylaşım talebinin tarafları arasında gizlidir
          (RLS korumalı).
        </p>
      </div>

      {/* Mesaj Akışı */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5"
      >
        {hasMore ? (
          <div className="flex justify-center pb-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loadingOlder}
              onClick={handleLoadOlderMessages}
              className="rounded-full text-xs"
            >
              {loadingOlder ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Daha eski mesajları yükle</span>
            </Button>
          </div>
        ) : null}

        {messages.length === 0 ? (
          <div className="mx-auto my-10 max-w-sm rounded-2xl border border-dashed border-border bg-surface-muted/40 p-6 text-center">
            <p className="text-sm font-semibold text-foreground">
              Sohbeti başlatın
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Buluşma saati ve ortak mahalle noktası için aşağıdaki tek tıkla
              hızlı yanıtları kullanabilirsiniz.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystemMessage) {
              return (
                <div key={msg.id} className="flex justify-center py-1">
                  <div className="max-w-md rounded-full border border-border bg-surface-muted/80 px-3.5 py-1 text-center text-[11px] font-medium text-muted-foreground">
                    <SafeUserText
                      text={msg.content}
                      allowNewlines={false}
                      maxLength={300}
                    />
                  </div>
                </div>
              );
            }

            const isOwn = msg.senderId === currentUserId;
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col",
                  isOwn ? "items-end" : "items-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-2xs sm:max-w-[72%]",
                    isOwn
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm border border-border bg-surface-muted/70 text-foreground",
                  )}
                >
                  <SafeUserText
                    as="p"
                    text={msg.content}
                    maxLength={2000}
                    className="whitespace-pre-wrap break-words"
                  />

                  <div
                    className={cn(
                      "mt-1 flex items-center justify-end gap-1 text-[10px]",
                      isOwn
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground",
                    )}
                  >
                    <time dateTime={msg.createdAtIso}>
                      {formatMessageClockTr(msg.createdAtIso)}
                    </time>
                    {isOwn ? (
                      msg.readAtIso ? (
                        <span
                          aria-label="Okundu"
                          title="Okundu"
                          className="inline-flex items-center gap-0.5 font-semibold"
                        >
                          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      ) : (
                        <span
                          aria-label="Gönderildi"
                          title="Gönderildi"
                          className="inline-flex items-center"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Yazıyor Göstergesi */}
        {counterpartTyping ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 text-xs font-medium text-muted-foreground"
          >
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-3 py-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
              <span className="ml-1">
                {thread.counterpartDisplayName} yazıyor…
              </span>
            </span>
          </div>
        ) : null}

        <div ref={bottomAnchorRef} />
      </div>

      {/* Hata Bildirimi */}
      {errorMessage ? (
        <div
          role="alert"
          className="mx-4 mb-2 rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg sm:mx-5"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Tek Tıkla Hızlı Yanıt Şablonları */}
      <div className="border-t border-border bg-surface-muted/30 px-4 pt-2.5 pb-2 sm:px-5">
        <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
          <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
          <span>Hızlı yanıtlar</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_REPLY_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={isSending}
              onClick={() => submitMessageText(tpl.text)}
              className="inline-flex min-h-8 items-center rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-foreground transition-colors duration-150 hover:border-primary/60 hover:bg-primary/10 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mesaj Yazma Alanı (Enter gönder, Shift+Enter alt satır) */}
      <form
        onSubmit={handleFormSubmit}
        className="border-t border-border bg-surface px-4 py-3 sm:px-5"
      >
        <div className="flex items-end gap-2">
          <label htmlFor="chat-message-input" className="sr-only">
            Mesajınızı yazın
          </label>
          <textarea
            id="chat-message-input"
            rows={1}
            maxLength={2000}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              emitTypingSignal();
            }}
            onKeyDown={handleKeyDown}
            placeholder="Komşunuza mesaj yazın…"
            className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-surface-muted/40 px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
          />

          <Button
            type="submit"
            disabled={isSending || draft.trim().length === 0}
            aria-label="Mesajı gönder"
            className="min-h-11 min-w-11 shrink-0 rounded-2xl px-4"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Gönder</span>
          </Button>
        </div>

        <p className="mt-1.5 text-[11px] text-muted-foreground">
          <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-mono text-[10px]">
            Enter
          </kbd>{" "}
          ile gönder •{" "}
          <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-mono text-[10px]">
            Shift + Enter
          </kbd>{" "}
          ile alt satır
        </p>
      </form>
    </section>
  );
}
