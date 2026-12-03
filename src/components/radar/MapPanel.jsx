import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, Marker, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { BARCELONA_CENTER } from "@/lib/districts";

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

const icons = { idle: dotIcon(false), active: dotIcon(true) };

function BusinessMarker({ item, active, onOpen }) {
  const marker = useRef(null);
  useEffect(() => {
    const element = marker.current?.getElement();
    if (!element) return;
    function openWithKeyboard(event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) onOpen?.(item, element);
    }
    element.addEventListener("keydown", openWithKeyboard);
    return () => element.removeEventListener("keydown", openWithKeyboard);
  }, [item, active, onOpen]);
  return (
    <Marker ref={marker} position={[item.lat, item.lng]} icon={active ? icons.active : icons.idle}
      title={"Abrir ficha de " + item.name}
      eventHandlers={{ click: event => onOpen?.(item, event.target.getElement()) }}>
      <Tooltip direction="top">{item.name}</Tooltip>
    </Marker>
  );
}

export default function MapPanel({ items, selectedKey, onOpen, center }) {
  const located = useMemo(() => items.filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)), [items]);
  const points = useMemo(() => located.map((item) => [item.lat, item.lng]), [located]);

  return (
    <div className="relative isolate h-[380px] overflow-hidden rounded-2xl border border-border lg:h-[560px]">
      <MapContainer
        center={center || BARCELONA_CENTER}
        zoom={12}
        scrollWheelZoom={true}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        {located.map((item) => {
          const key = item.dedupe_key || item.external_id || item.id;
          return <BusinessMarker key={key} item={item} active={key === selectedKey} onOpen={onOpen} />;
        })}
      </MapContainer>
    </div>
  );
}