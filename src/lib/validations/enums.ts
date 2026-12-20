export const VERIFICATION_LEVELS = [
  "UNVERIFIED",
  "EMAIL_VERIFIED",
  "PHONE_VERIFIED",
  "NEIGHBORHOOD_VERIFIED",
] as const;
export type VerificationLevelValue = (typeof VERIFICATION_LEVELS)[number];

export const ITEM_CATEGORIES = [
  "TOOLS",
  "ELECTRONICS",
  "KITCHEN",
  "BOOKS",
  "SPORTS",
  "CAMPING",
  "BABY_KIDS",
  "CLEANING",
  "GARDEN",
  "OTHER",
] as const;
export type ItemCategoryValue = (typeof ITEM_CATEGORIES)[number];

export const ITEM_CONDITIONS = ["LIKE_NEW", "GOOD", "FAIR"] as const;
export type ItemConditionValue = (typeof ITEM_CONDITIONS)[number];

export const ITEM_SHARING_TYPES = ["BORROW", "GIFT", "BOTH"] as const;
export type ItemSharingTypeValue = (typeof ITEM_SHARING_TYPES)[number];

export const ITEM_STATUSES = [
  "AVAILABLE",
  "RESERVED",
  "BORROWED",
  "PAUSED",
  "ARCHIVED",
] as const;
export type ItemStatusValue = (typeof ITEM_STATUSES)[number];

export const BORROW_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "HANDED_OVER",
  "RETURNED",
  "REJECTED",
  "CANCELLED",
  "OVERDUE",
] as const;
export type BorrowRequestStatusValue = (typeof BORROW_REQUEST_STATUSES)[number];

export const NEED_URGENCIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type NeedUrgencyValue = (typeof NEED_URGENCIES)[number];

export const NEED_REQUEST_STATUSES = [
  "OPEN",
  "MATCHED",
  "FULFILLED",
  "CLOSED",
] as const;
export type NeedRequestStatusValue = (typeof NEED_REQUEST_STATUSES)[number];

export const REPORT_REASONS = [
  "INAPPROPRIATE_CONTENT",
  "FAKE_LISTING",
  "NO_SHOW",
  "DAMAGED_ITEM",
  "HARASSMENT",
  "PRIVACY_VIOLATION",
  "SPAM",
  "OTHER",
] as const;
export type ReportReasonValue = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = [
  "OPEN",
  "IN_REVIEW",
  "RESOLVED",
  "DISMISSED",
] as const;
export type ReportStatusValue = (typeof REPORT_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  "BORROW_REQUEST_CREATED",
  "BORROW_REQUEST_APPROVED",
  "BORROW_REQUEST_REJECTED",
  "BORROW_REQUEST_CANCELLED",
  "HANDOVER_CONFIRMED",
  "RETURN_CONFIRMED",
  "RETURN_REMINDER",
  "NEW_MESSAGE",
  "NEED_MATCH_SUGGESTION",
  "NEED_OFFER_RECEIVED",
  "REVIEW_RECEIVED",
  "REPORT_UPDATED",
] as const;
export type NotificationTypeValue = (typeof NOTIFICATION_TYPES)[number];

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
  "image/avif",
] as const;
export const ALLOWED_IMAGE_EXTENSIONS = [
  ".webp",
  ".jpg",
  ".jpeg",
  ".png",
  ".avif",
] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
