import type {
  BorrowRequestStatusValue,
  ItemCategoryValue,
  ItemConditionValue,
  ItemSharingTypeValue,
  ItemStatusValue,
  NeedRequestStatusValue,
  NeedUrgencyValue,
  ReportReasonValue,
  ReportStatusValue,
  VerificationLevelValue,
} from "../validations/enums";

export type BadgeTone = "success" | "warning" | "info" | "danger" | "neutral";

export interface StatusBadgeMeta {
  label: string;
  description: string;
  tone: BadgeTone;
}

export const BADGE_TONE_CLASSES: Record<
  BadgeTone,
  { container: string; dot: string }
> = {
  success: {
    container:
      "border-status-success-border bg-status-success-bg text-status-success-fg",
    dot: "bg-status-success-fg",
  },
  warning: {
    container:
      "border-status-warning-border bg-status-warning-bg text-status-warning-fg",
    dot: "bg-status-warning-fg",
  },
  info: {
    container:
      "border-status-info-border bg-status-info-bg text-status-info-fg",
    dot: "bg-status-info-fg",
  },
  danger: {
    container:
      "border-status-danger-border bg-status-danger-bg text-status-danger-fg",
    dot: "bg-status-danger-fg",
  },
  neutral: {
    container:
      "border-status-neutral-border bg-status-neutral-bg text-status-neutral-fg",
    dot: "bg-status-neutral-fg",
  },
};

export const ITEM_STATUS_BADGES: Record<ItemStatusValue, StatusBadgeMeta> = {
  AVAILABLE: {
    label: "Müsait",
    description: "Komşular şu anda ödünç alma talebi gönderebilir.",
    tone: "success",
  },
  RESERVED: {
    label: "Rezerve Edildi",
    description: "Bir komşu ile teslim için onaylandı.",
    tone: "warning",
  },
  BORROWED: {
    label: "Ödünçte",
    description: "Eşya şu anda bir komşunun kullanımında.",
    tone: "info",
  },
  PAUSED: {
    label: "Geçici Duraklatıldı",
    description: "İlan sahibi paylaşımı geçici olarak durdurdu.",
    tone: "neutral",
  },
  ARCHIVED: {
    label: "Arşivlendi",
    description: "İlan yayından kaldırıldı.",
    tone: "neutral",
  },
};

export const ITEM_CONDITION_BADGES: Record<
  ItemConditionValue,
  StatusBadgeMeta
> = {
  LIKE_NEW: {
    label: "Yeni Gibi",
    description: "Çok az kullanılmış, kusursuz durumda.",
    tone: "success",
  },
  GOOD: {
    label: "İyi Durumda",
    description: "Sorunsuz çalışıyor, normal kullanım izleri var.",
    tone: "info",
  },
  FAIR: {
    label: "İş Görür",
    description: "Kozmetik yıpranma var ancak işlevini yerine getiriyor.",
    tone: "warning",
  },
};

export const ITEM_SHARING_TYPE_BADGES: Record<
  ItemSharingTypeValue,
  StatusBadgeMeta
> = {
  BORROW: {
    label: "Ödünç Verilir",
    description: "Belirli süre sonunda sahibine iade edilir.",
    tone: "info",
  },
  GIFT: {
    label: "Dayanışma Hediyesi",
    description: "İade beklenmeden ihtiyaç sahibine ücretsiz verilir.",
    tone: "success",
  },
  BOTH: {
    label: "Ödünç / Hediye",
    description: "İhtiyaca göre ödünç veya kalıcı paylaşılabilir.",
    tone: "success",
  },
};

export const ITEM_CATEGORY_LABELS: Record<ItemCategoryValue, string> = {
  TOOLS: "Tamirat & El Aletleri",
  ELECTRONICS: "Elektronik",
  KITCHEN: "Mutfak & Ev Gereçleri",
  BOOKS: "Kitap & Ders Materyali",
  SPORTS: "Spor & Kondisyon",
  CAMPING: "Kamp & Outdoor",
  BABY_KIDS: "Bebek & Çocuk",
  CLEANING: "Temizlik Ekipmanları",
  GARDEN: "Bahçe & Balkon",
  OTHER: "Diğer Eşyalar",
};

export const BORROW_REQUEST_STATUS_BADGES: Record<
  BorrowRequestStatusValue,
  StatusBadgeMeta
> = {
  PENDING: {
    label: "Onay Bekliyor",
    description: "Eşya sahibinin yanıtı bekleniyor.",
    tone: "warning",
  },
  APPROVED: {
    label: "Onaylandı",
    description: "Teslim buluşması için hazır.",
    tone: "info",
  },
  HANDED_OVER: {
    label: "Teslim Edildi",
    description: "Eşya ödünç alan komşuya teslim edildi.",
    tone: "info",
  },
  RETURNED: {
    label: "İade Tamamlandı",
    description: "Eşya zamanında ve güvenle sahibine döndü.",
    tone: "success",
  },
  REJECTED: {
    label: "Reddedildi",
    description: "Eşya sahibi bu tarihler için uygun değil.",
    tone: "danger",
  },
  CANCELLED: {
    label: "İptal Edildi",
    description: "Talep teslim öncesinde iptal edildi.",
    tone: "neutral",
  },
  OVERDUE: {
    label: "İade Gecikti",
    description: "Planlanan iade tarihi geçti, iletişim kurulmalı.",
    tone: "danger",
  },
};

export const VERIFICATION_LEVEL_BADGES: Record<
  VerificationLevelValue,
  StatusBadgeMeta
> = {
  UNVERIFIED: {
    label: "Yeni Komşu",
    description: "Henüz ek doğrulama adımı tamamlanmadı.",
    tone: "neutral",
  },
  EMAIL_VERIFIED: {
    label: "E-posta Doğrulandı",
    description: "E-posta adresi onaylanmış hesap.",
    tone: "info",
  },
  PHONE_VERIFIED: {
    label: "Telefon Doğrulandı",
    description: "Telefon numarası doğrulanmış güvenilir hesap.",
    tone: "success",
  },
  NEIGHBORHOOD_VERIFIED: {
    label: "Doğrulanmış Mahalleli",
    description: "Mahalle/kampüs konumu doğrulanmış komşu.",
    tone: "success",
  },
};

export const NEED_URGENCY_BADGES: Record<NeedUrgencyValue, StatusBadgeMeta> = {
  LOW: {
    label: "Esnek Zamanlı",
    description: "Önümüzdeki günlerde karşılanabilir.",
    tone: "neutral",
  },
  MEDIUM: {
    label: "Yakın Zamanda",
    description: "Birkaç gün içinde ihtiyaç duyuluyor.",
    tone: "warning",
  },
  HIGH: {
    label: "Acil İhtiyaç",
    description: "Bugün mahallede hızlı destek aranıyor.",
    tone: "danger",
  },
};

export const NEED_REQUEST_STATUS_BADGES: Record<
  NeedRequestStatusValue,
  StatusBadgeMeta
> = {
  OPEN: {
    label: "Destek Aranıyor",
    description: "Komşulardan eşleşme bekleniyor.",
    tone: "info",
  },
  MATCHED: {
    label: "Komşu Eşleşti",
    description: "Uygun bir eşya bulundu, görüşülüyor.",
    tone: "warning",
  },
  FULFILLED: {
    label: "İhtiyaç Karşılandı",
    description: "Mahalle dayanışmasıyla çözüldü.",
    tone: "success",
  },
  CLOSED: {
    label: "Kapatıldı",
    description: "İhtiyaç ilanı sonlandırıldı.",
    tone: "neutral",
  },
};

export const REPORT_STATUS_BADGES: Record<ReportStatusValue, StatusBadgeMeta> =
  {
    OPEN: {
      label: "İnceleme Sırasında",
      description: "Bildiriminiz alındı, moderasyon ekibine iletildi.",
      tone: "warning",
    },
    IN_REVIEW: {
      label: "İnceleniyor",
      description: "Güvenlik ekibi bildirimi değerlendiriyor.",
      tone: "info",
    },
    RESOLVED: {
      label: "Çözümlendi",
      description: "Gerekli topluluk güvenliği aksiyonu alındı.",
      tone: "success",
    },
    DISMISSED: {
      label: "Kapatıldı",
      description: "İnceleme tamamlandı ve kayıt kapatıldı.",
      tone: "neutral",
    },
  };

export const REPORT_REASON_LABELS: Record<ReportReasonValue, string> = {
  INAPPROPRIATE_CONTENT: "Uygunsuz İçerik veya Görsel",
  FAKE_LISTING: "Yanıltıcı veya Sahte İlan",
  NO_SHOW: "Buluşmaya Gelmeme",
  DAMAGED_ITEM: "Eşyaya Zarar Verme",
  HARASSMENT: "Rahatsız Edici Davranış",
  PRIVACY_VIOLATION: "Konum veya Kişisel Veri İhlali",
  SPAM: "İstenmeyen Reklam / Spam",
  OTHER: "Diğer Güvenlik Bildirimi",
};
