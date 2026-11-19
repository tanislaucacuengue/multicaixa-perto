import type { WaterPoint } from "@shared/points";

/**
 * Snapshot público obtido via Overpass em 17/11/2026 para a caixa geográfica da área-piloto.
 * É apenas fallback de disponibilidade; a fonte e os identificadores originais continuam visíveis.
 */
export const OSM_CACHE_FETCHED_AT = "2026-11-17T22:29:18.000Z";

export const OSM_CACHE_POINTS: WaterPoint[] = [
  {
    id: "osm-node-1489657110",
    name: "Fontaneraio",
    type: "Ponto de água potável (tag OSM)",
    description: null,
    municipality: "Viana",
    province: "Luanda",
    community: null,
    locationLabel: "Área-piloto de Viana",
    latitude: -8.8224105,
    longitude: 13.2704922,
    state: "NAO_VERIFICADO",
    sourceType: "public_source",
    sourceName: "OpenStreetMap via Overpass (snapshot)",
    sourceUrl: "https://www.openstreetmap.org/node/1489657110",
    sourceRecordId: "node/1489657110",
    sourceUpdatedAt: null,
    importedAt: OSM_CACHE_FETCHED_AT,
    lastVerifiedAt: null,
    tags: { amenity: "drinking_water", designation: "Fontaneraio" },
    isDemo: false,
  },
  {
    id: "osm-node-4749182564",
    name: "Faive Lda H2O",
    type: "Ponto de água potável (tag OSM)",
    description: null,
    municipality: "Viana",
    province: "Luanda",
    community: null,
    locationLabel: "Área-piloto de Viana",
    latitude: -8.9422469,
    longitude: 13.3961925,
    state: "NAO_VERIFICADO",
    sourceType: "public_source",
    sourceName: "OpenStreetMap via Overpass (snapshot)",
    sourceUrl: "https://www.openstreetmap.org/node/4749182564",
    sourceRecordId: "node/4749182564",
    sourceUpdatedAt: null,
    importedAt: OSM_CACHE_FETCHED_AT,
    lastVerifiedAt: null,
    tags: { amenity: "drinking_water", name: "Faive Lda H2O", "name:pt": "FAIVE Lda H2O" },
    isDemo: false,
  },
];
