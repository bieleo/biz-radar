import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { BARCELONA_CENTER } from "@/lib/districts";
import { sectorLabel } from "@/lib/sectors";

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }
    map.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
  }, [map, points]);
  return null;
}

const dotIcon = (active) =>
  L.divIcon({
    className: "",
    html: `<span style="display:block;width:${active ? 18 : 12}px;height:${active ? 18 : 12}px;border-radius:9999px;background:${
      active ? "#0EA5A5" : "#0B1F33"
    };border:2px solid #fff;box-shadow:0 2px 8px rgba(11,31,51,.35)"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

export default function MapPanel({ items, selectedKey, onSelect, center }) {
  const located = items.filter((item) => typeof item.lat === "number" && typeof item.lng === "number");
  const points = located.map((item) => [item.lat, item.lng]);

  return (
    <div className="h-[380px] overflow-hidden rounded-2xl border border-border lg:h-[560px]">
      <MapContainer
        center={center || BARCELONA_CENTER}
        zoom={12}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        {located.map((item) => {
          const key = item.dedupe_key || item.external_id || item.id;
          const active = key === selectedKey;
          return (
            <Marker
              key={key}
              position={[item.lat, item.lng]}
              icon={dotIcon(active)}
              eventHandlers={{ click: () => onSelect?.(key) }}
            >
              <Popup>
                <span className="block font-semibold text-[#0B1F33]">{item.name}</span>
                <span className="block text-xs text-slate-500">
                  {sectorLabel(item.sector)}
                  {item.district ? ` · ${item.district}` : ""}
                </span>
                {item.address && <span className="mt-1 block text-xs">{item.address}</span>}
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}