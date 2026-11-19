import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { WaterPoint } from "@shared/points";

const VIANA_CENTER: L.LatLngExpression = [-8.91, 13.36];

export default function WaterMap({ points, onSelect }: { points: WaterPoint[]; onSelect?: (point: WaterPoint) => void }) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current, { zoomControl: false, scrollWheelZoom: false }).setView(VIANA_CENTER, 11);
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(map);
    mapInstance.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapInstance.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstance.current || !layerRef.current) return;
    layerRef.current.clearLayers();

    const bounds: L.LatLngExpression[] = [];
    points.forEach(point => {
      const position: L.LatLngExpression = [point.latitude, point.longitude];
      bounds.push(position);
      const marker = L.circleMarker(position, {
        radius: 8,
        color: "#087E8B",
        weight: 3,
        fillColor: "#13A6B5",
        fillOpacity: 0.95,
      });
      marker.bindTooltip(point.name, { direction: "top", offset: [0, -8] });
      marker.on("click", () => onSelect?.(point));
      marker.addTo(layerRef.current!);
    });

    if (bounds.length > 0) {
      mapInstance.current.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 14 });
    }
  }, [points, onSelect]);

  return (
    <div className="map-shell" aria-label="Mapa dos pontos de água registados na área-piloto de Viana">
      <div ref={mapRef} className="water-map" />
      {points.length === 0 && <div className="map-empty">Sem pontos para mostrar no mapa.</div>}
    </div>
  );
}
