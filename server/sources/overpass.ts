import type { PointFilters, PointsResponse, PointState, VerificationStatus, WaterPoint } from "@shared/points";
import { OSM_CACHE_FETCHED_AT, OSM_CACHE_POINTS } from "./osm-cache";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const OSM_COPYRIGHT_URL = "https://www.openstreetmap.org/copyright";
const AREA_BOUNDS = {
  south: -9.05,
  west: 13.2,
  north: -8.75,
  east: 13.55,
};

const SOURCE = {
  name: "OpenStreetMap via Overpass",
  url: OSM_COPYRIGHT_URL,
  coverage: "Área-piloto aproximada de Viana, Luanda",
  note: "Registo cartográfico público. A presença no mapa não confirma funcionamento nem potabilidade.",
};

const RESPONSE_CACHE_TTL_MS = 60_000;
let cachedResponse: { value: PointsResponse; expiresAt: number } | null = null;
let inFlightResponse: Promise<PointsResponse> | null = null;

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type OverpassResponse = { elements?: OverpassElement[] };

function getCoordinates(element: OverpassElement) {
  if (typeof element.lat === "number" && typeof element.lon === "number") {
    return { latitude: element.lat, longitude: element.lon };
  }
  if (element.center) return { latitude: element.center.lat, longitude: element.center.lon };
  return null;
}

function getType(tags: Record<string, string>) {
  if (tags.amenity === "drinking_water") return "Ponto de água potável (tag OSM)";
  if (tags.amenity === "water_point") return "Ponto de água";
  if (tags.man_made === "water_well") return "Poço de água";
  return "Ponto de água";
}

function normalizeElement(element: OverpassElement, importedAt: string): WaterPoint | null {
  const coordinates = getCoordinates(element);
  if (!coordinates) return null;

  const tags = element.tags ?? {};
  const recordId = `${element.type}/${element.id}`;
  const community = tags["addr:suburb"] ?? tags["addr:neighbourhood"] ?? tags.place ?? null;
  const label = tags.name ?? tags["name:pt"] ?? tags.designation ?? `Registo ${recordId}`;

  return {
    id: `osm-${element.type}-${element.id}`,
    name: label,
    type: getType(tags),
    description: tags.description ?? null,
    municipality: "Viana",
    province: "Luanda",
    community,
    locationLabel: community ?? "Área-piloto de Viana",
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    state: "NAO_VERIFICADO" satisfies PointState,
    sourceType: "public_source" satisfies VerificationStatus,
    sourceName: SOURCE.name,
    sourceUrl: `https://www.openstreetmap.org/${recordId}`,
    sourceRecordId: recordId,
    sourceUpdatedAt: null,
    importedAt,
    lastVerifiedAt: null,
    tags,
    isDemo: false,
  };
}

function buildQuery() {
  return `[out:json][timeout:20];(nwr["amenity"="drinking_water"](${AREA_BOUNDS.south},${AREA_BOUNDS.west},${AREA_BOUNDS.north},${AREA_BOUNDS.east});nwr["amenity"="water_point"](${AREA_BOUNDS.south},${AREA_BOUNDS.west},${AREA_BOUNDS.north},${AREA_BOUNDS.east});nwr["man_made"="water_well"](${AREA_BOUNDS.south},${AREA_BOUNDS.west},${AREA_BOUNDS.north},${AREA_BOUNDS.east}););out center tags;`;
}

async function fetchFromEndpoint(endpoint: string, query: string) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "User-Agent": "AquaPonto/0.1 (public water information prototype)",
    },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Overpass respondeu com HTTP ${response.status}`);
  return (await response.json()) as OverpassResponse;
}

async function fetchOverpassUncached(): Promise<PointsResponse> {
  const fetchedAt = new Date().toISOString();
  const query = buildQuery();
  const results = await Promise.allSettled(OVERPASS_ENDPOINTS.map(endpoint => fetchFromEndpoint(endpoint, query)));
  const successful = results.find(result => result.status === "fulfilled");
  if (successful?.status === "fulfilled") {
    const points = (successful.value.elements ?? [])
      .map(element => normalizeElement(element, fetchedAt))
      .filter((point): point is WaterPoint => point !== null);
    return { points, fetchedAt, source: { ...SOURCE, mode: "live" as const } };
  }

  const errors = results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason instanceof Error ? result.reason.message : "erro desconhecido");
  console.warn(`[AquaPonto] Overpass indisponível; a usar snapshot OSM: ${errors.join(" | ")}`);
  return {
    points: OSM_CACHE_POINTS,
    fetchedAt: OSM_CACHE_FETCHED_AT,
    source: {
      ...SOURCE,
      name: "OpenStreetMap via Overpass (snapshot de disponibilidade)",
      mode: "cache" as const,
      note: `${SOURCE.note} A consulta ao vivo está temporariamente indisponível; a interface está a usar um snapshot público datado de 17/11/2026.`,
    },
  };
}

async function fetchOverpass(): Promise<PointsResponse> {
  const now = Date.now();
  if (cachedResponse && cachedResponse.expiresAt > now) return cachedResponse.value;
  if (!inFlightResponse) {
    inFlightResponse = fetchOverpassUncached().then(value => {
      cachedResponse = { value, expiresAt: Date.now() + RESPONSE_CACHE_TTL_MS };
      return value;
    }).finally(() => {
      inFlightResponse = null;
    });
  }
  return inFlightResponse;
}

function matchesFilters(point: WaterPoint, filters: PointFilters) {
  const query = filters.query?.trim().toLowerCase();
  const haystack = [point.name, point.type, point.community, point.locationLabel, point.sourceRecordId]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (query && !haystack.includes(query)) return false;
  if (filters.type && filters.type !== "TODOS" && point.type !== filters.type) return false;
  if (filters.state && filters.state !== "TODOS" && point.state !== filters.state) return false;
  if (filters.source && filters.source !== "TODAS" && point.sourceType !== filters.source) return false;
  return true;
}

export async function listWaterPoints(filters: PointFilters = {}): Promise<PointsResponse> {
  const result = await fetchOverpass();
  return { ...result, points: result.points.filter(point => matchesFilters(point, filters)) };
}

export async function getWaterPoint(id: string) {
  const result = await fetchOverpass();
  return result.points.find(point => point.id === id) ?? null;
}
