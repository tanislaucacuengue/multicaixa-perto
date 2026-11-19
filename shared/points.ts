export type PointState =
  | "OPERACIONAL"
  | "INDISPONIVEL"
  | "EM_MANUTENCAO"
  | "NAO_VERIFICADO"
  | "DESACTIVADO";

export type VerificationStatus =
  | "public_source"
  | "field_verified"
  | "community_report"
  | "demo";

export type WaterPoint = {
  id: string;
  name: string;
  type: string;
  description: string | null;
  municipality: string;
  province: string;
  community: string | null;
  locationLabel: string | null;
  latitude: number;
  longitude: number;
  state: PointState;
  sourceType: VerificationStatus;
  sourceName: string;
  sourceUrl: string;
  sourceRecordId: string;
  sourceUpdatedAt: string | null;
  importedAt: string;
  lastVerifiedAt: string | null;
  tags: Record<string, string>;
  isDemo: boolean;
};

export type PointFilters = {
  query?: string;
  type?: string;
  state?: PointState | "TODOS";
  source?: VerificationStatus | "TODAS";
};

export type PointsResponse = {
  points: WaterPoint[];
  fetchedAt: string;
  source: {
    name: string;
    url: string;
    coverage: string;
    note: string;
    mode?: "live" | "cache";
  };
};

export const POINT_STATE_LABELS: Record<PointState, string> = {
  OPERACIONAL: "Operacional",
  INDISPONIVEL: "Indisponível",
  EM_MANUTENCAO: "Em manutenção",
  NAO_VERIFICADO: "Não verificado",
  DESACTIVADO: "Desactivado",
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  public_source: "Fonte pública",
  field_verified: "Verificado em campo",
  community_report: "Relato comunitário",
  demo: "Demonstração",
};
