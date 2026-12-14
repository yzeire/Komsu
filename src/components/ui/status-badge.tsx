import {
  BADGE_TONE_CLASSES,
  type StatusBadgeMeta,
} from "@/lib/constants/status-badges";

export interface StatusBadgeProps {
  meta: StatusBadgeMeta;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({
  meta,
  showDot = true,
  className = "",
}: StatusBadgeProps) {
  const toneStyle = BADGE_TONE_CLASSES[meta.tone];

  return (
    <span
      title={meta.description}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${toneStyle.container} ${className}`.trim()}
    >
      {showDot ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${toneStyle.dot}`}
        />
      ) : null}
      <span>{meta.label}</span>
    </span>
  );
}
