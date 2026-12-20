import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { BorrowChatRoom } from "@/components/messaging/borrow-chat-room";
import { ReportButtonModal } from "@/components/moderation/report-modal";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  getChatThreadDetails,
  markThreadMessagesAsRead,
} from "@/lib/messaging/messaging-service";
import { uuidSchema, validateWithZod } from "@/lib/validations";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

interface ChatThreadPageProps {
  params: Promise<{ requestId: string }>;
}

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Komşu Sohbeti",
  description:
    "Ödünç talebine bağlı 1-1 gerçek zamanlı, RLS korumalı komşu sohbet odası.",
};

export default async function ChatThreadPage({ params }: ChatThreadPageProps) {
  const { requestId } = await params;
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect(`/giris?next=${encodeURIComponent(`/mesajlar/${requestId}`)}`);
  }

  const validId = validateWithZod(uuidSchema, requestId);
  if (!validId.ok) {
    notFound();
  }

  const details = await getChatThreadDetails(sessionUser.id, validId.data, 20);
  if (!details.ok || !details.thread) {
    notFound();
  }

  // Odaya girildiğinde karşı tarafın okunmamış mesajlarını okundu işaretle
  await markThreadMessagesAsRead(sessionUser.id, validId.data);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-3 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex justify-end">
          <ReportButtonModal
            targetLabel="Bu Sohbet / Paylaşım"
            borrowRequestId={details.thread.borrowRequestId}
            reportedUserId={details.thread.counterpartId}
            defaultReason="HARASSMENT"
            buttonLabel="Sohbeti Bildir"
            compact
          />
        </div>
        <BorrowChatRoom
          currentUserId={sessionUser.id}
          currentUserDisplayName={sessionUser.displayName}
          thread={details.thread}
          initialMessages={details.messages}
          initialHasMore={details.hasMore}
          initialNextCursor={details.nextCursor}
        />
      </main>
    </div>
  );
}
