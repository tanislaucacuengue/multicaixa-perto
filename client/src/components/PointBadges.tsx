import { CheckCircle2, Database, MapPin, ShieldAlert, Sparkles } from "lucide-react";
import type { PointState, VerificationStatus } from "@shared/points";
import { POINT_STATE_LABELS, VERIFICATION_LABELS } from "@shared/points";

const stateClasses: Record<PointState, string> = {
  OPERACIONAL: "status status--success",
  INDISPONIVEL: "status status--danger",
  EM_MANUTENCAO: "status status--warning",
  NAO_VERIFICADO: "status status--neutral",
  DESACTIVADO: "status status--neutral",
};

const sourceIcons: Record<VerificationStatus, typeof Database> = {
  public_source: MapPin,
  field_verified: CheckCircle2,
  community_report: ShieldAlert,
  demo: Sparkles,
};

export function StateBadge({ state }: { state: PointState }) {
  return <span className={stateClasses[state]}>{POINT_STATE_LABELS[state]}</span>;
}

export function SourceBadge({ source }: { source: VerificationStatus }) {
  const Icon = sourceIcons[source];
  return (
    <span className={`source-badge source-badge--${source}`}>
      <Icon size={13} aria-hidden="true" />
      {VERIFICATION_LABELS[source]}
    </span>
  );
}
