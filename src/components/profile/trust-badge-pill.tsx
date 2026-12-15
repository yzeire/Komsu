import { Award, ShieldCheck, Sprout, Zap } from "lucide-react";
import { BADGE_TONE_CLASSES } from "@/lib/constants/status-badges";
import type { NeighborTrustBadge } from "@/lib/trust/trust-badges";

interface TrustBadgePillProps {
  badge: NeighborTrustBadge;
}

const ICON_MAP = {
  ShieldCheck,
  Zap,
  Award,
  Sprout,
} as const;

export function TrustBadgePill({ badge }: TrustBadgePillProps) {
  const styles = BADGE_TONE_CLASSES[badge.tone];
  const Icon = ICON_MAP[badge.iconName];

  return (
    <span
      title={badge.description}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-tight ${styles.container}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{badge.label}</span>
    </span>
  );
}
