"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { inGreaterVancouver } from "@/lib/geo";
import type { Property } from "@/lib/types";
import { propertyHref } from "@/lib/listing-url";
import { formatPrice } from "@/lib/search";
import "leaflet/dist/leaflet.css";

function priceIcon(price: number, selected: boolean) {
  const label =
    price >= 1_000_000
      ? `$${(price / 1_000_000).toFixed(price % 1_000_000 === 0 ? 0 : 1)}M`
      : `$${Math.round(price / 1000)}K`;

  return L.divIcon({
    className: "",
    iconSize: [64, 28],
    iconAnchor: [32, 28],
    popupAnchor: [0, -24],
    html: `<div style="
      background:${selected ? "#04427d" : "#3498d8"};
      color:#fff;
      font:600 11px Lato,system-ui,sans-serif;
      padding:4px 8px;
      border-radius:4px;
      box-shadow:0 2px 8px rgba(4,66,125,.35);
      white-space:nowrap;
      border:2px solid #fff;
      text-align:center;
    ">${label}</div>`,
  });
}

function clusterIcon(count: number) {
  return L.divIcon({
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div style="width:44px;height:44px;border-radius:999px;background:#04427d;color:#fff;display:grid;place-items:center;font:700 14px Lato,system-ui,sans-serif;border:2px solid #fff;box-shadow:0 2px 8px rgba(4,66,125,.35)">${count}</div>`,
  });
}

function zoomCluster(map: L.Map, items: Property[]) {
  const current = map.getZoom();
  const maxZoom = map.getMaxZoom() || 18;
  const bounds = L.latLngBounds(items.map((item) => [item.lat, item.lng] as [number, number]));
  let target = Math.min(current + 2, maxZoom);
  if (bounds.isValid() && !bounds.getNorthEast().equals(bounds.getSouthWest())) {
    const fitted = map.getBoundsZoom(bounds.pad(0.15), false);
    if (fitted > current) target = Math.min(fitted, current + 2, maxZoom);
  }
  if (target <= current) target = Math.min(current + 1, maxZoom);
  if (target <= current) return;
  map.setView(bounds.isValid() ? bounds.getCenter() : map.getCenter(), target, { animate: true });
}

function PriceMarkers({
  properties,
  selectedId,
  onSelect,
}: {
  properties: Property[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const update = () => {
      setZoom(map.getZoom());
      setTick((value) => value + 1);
    };
    map.on("zoomend", update);
    map.on("moveend", update);
    return () => {
      map.off("zoomend", update);
      map.off("moveend", update);
    };
  }, [map]);

  const groups = useMemo(() => {
    const local = properties.filter((property) => inGreaterVancouver(property.lat, property.lng));
    const points = local.map((property) => {
      const point = map.latLngToContainerPoint([property.lat, property.lng]);
      return { property, x: point.x, y: point.y };
    });
    const parent = points.map((_, index) => index);
    const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index])));
    const radius = 72;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        if (dx * dx + dy * dy <= radius * radius) parent[find(i)] = find(j);
      }
    }
    const grouped = new Map<number, Property[]>();
    points.forEach((point, index) => {
      const root = find(index);
      const list = grouped.get(root) ?? [];
      list.push(point.property);
      grouped.set(root, list);
    });
    return [...grouped.values()].map((items) => ({
      id: items.map((item) => item.id).sort().join(","),
      lat: items.reduce((sum, item) => sum + item.lat, 0) / items.length,
      lng: items.reduce((sum, item) => sum + item.lng, 0) / items.length,
      items,
    }));
  }, [map, properties, tick, zoom]);

  return (
    <>
      {groups.map((group) =>
        group.items.length === 1 ? (
          <Marker
            key={group.id}
            position={[group.items[0].lat, group.items[0].lng]}
            icon={priceIcon(group.items[0].price, group.items[0].id === selectedId)}
            eventHandlers={{ click: () => onSelect(group.items[0].id) }}
          >
            <Popup>
              <div className="min-w-[160px] font-[family-name:var(--font-sans)] text-sm">
                <p className="font-semibold text-[var(--cedar-deep)]">{formatPrice(group.items[0].price)}</p>
                <p className="mt-0.5 text-[var(--ink)]">{group.items[0].address}</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  {group.items[0].beds} bd · {group.items[0].baths} ba · {group.items[0].sqft.toLocaleString()} sf
                </p>
                <a href={propertyHref(group.items[0])} className="mt-2 inline-block text-[var(--cedar)] hover:underline">
                  View details
                </a>
              </div>
            </Popup>
          </Marker>
        ) : (
          <Marker
            key={group.id}
            position={[group.lat, group.lng]}
            icon={clusterIcon(group.items.length)}
            eventHandlers={{
              click: () => zoomCluster(map, group.items),
              keydown: (event) => {
                const key = event.originalEvent?.key;
                if (key === "Enter" || key === " ") zoomCluster(map, group.items);
              },
            }}
          />
        )
      )}
    </>
  );
}

function WheelZoom() {
  const map = useMap();
  useEffect(() => {
    map.scrollWheelZoom.disable();
    const container = map.getContainer();
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) map.scrollWheelZoom.enable();
      else map.scrollWheelZoom.disable();
    };
    const onClick = () => map.scrollWheelZoom.enable();
    const onLeave = () => map.scrollWheelZoom.disable();
    container.addEventListener("wheel", onWheel, { capture: true });
    container.addEventListener("click", onClick);
    container.addEventListener("mouseleave", onLeave);
    return () => {
      container.removeEventListener("wheel", onWheel, { capture: true });
      container.removeEventListener("click", onClick);
      container.removeEventListener("mouseleave", onLeave);
    };
  }, [map]);
  return null;
}

function FitBounds({
  properties,
  selectedId,
  circle,
}: {
  properties: Property[];
  selectedId: string | null;
  circle?: { lat: number; lng: number; km: number } | null;
}) {
  const map = useMap();
  const fitted = useRef("");

  useEffect(() => {
    if (circle && !selectedId) {
      const key = `${circle.lat.toFixed(4)}:${circle.lng.toFixed(4)}:${circle.km}`;
      if (fitted.current === key) return;
      fitted.current = key;
      const bounds = L.latLng(circle.lat, circle.lng).toBounds(Math.max(circle.km, 0.4) * 2200);
      if (bounds.isValid()) map.fitBounds(bounds, { animate: true, padding: [28, 28] });
      return;
    }
    const withCoords = properties.filter((p) => inGreaterVancouver(p.lat, p.lng));
    if (withCoords.length === 0) return;
    const signature = withCoords.map((property) => property.id).join(",");
    if (selectedId) {
      const selected = withCoords.find((p) => p.id === selectedId);
      if (selected) {
        const currentZoom = map.getZoom();
        const nextZoom = Number.isFinite(currentZoom) ? Math.max(currentZoom, 13) : 13;
        map.flyTo([selected.lat, selected.lng], nextZoom, { duration: 0.6 });
        return;
      }
    }
    if (fitted.current === signature) return;
    fitted.current = signature;
    const bounds = L.latLngBounds(withCoords.map((p) => [p.lat, p.lng] as [number, number]));
    if (bounds.isValid()) {
      const zoom = map.getBoundsZoom(bounds.pad(0.18), false, L.point(28, 28));
      map.setView(bounds.getCenter(), Math.min(13, Math.max(7, zoom)), { animate: true });
    }
  }, [map, properties, selectedId, circle]);

  return null;
}

export function SearchMap({
  properties,
  selectedId,
  onSelect,
  circle,
  onCircle,
  shape,
  onShape,
}: {
  properties: Property[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  circle?: { lat: number; lng: number; km: number } | null;
  onCircle?: (circle: { lat: number; lng: number; km: number } | null) => void;
  shape?: { lat: number; lng: number }[] | null;
  onShape?: (shape: { lat: number; lng: number }[] | null) => void;
}) {
  const center = useMemo<[number, number]>(() => {
    if (circle) return [circle.lat, circle.lng];
    const local = properties.filter((p) => inGreaterVancouver(p.lat, p.lng));
    if (local.length === 0) return [49.2827, -123.1207];
    const lat =
      local.reduce((s, p) => s + p.lat, 0) / local.length;
    const lng =
      local.reduce((s, p) => s + p.lng, 0) / local.length;
    return [lat, lng];
  }, [properties, circle]);
  const [drawing, setDrawing] = useState(false);
  const [canClose, setCanClose] = useState(false);
  const closeShape = useRef<(() => void) | null>(null);

  return (
    <div className="relative h-full w-full">
    <MapContainer
      center={center}
      zoom={11}
      className="h-full w-full rounded-sm [&_.leaflet-control-attribution]:text-[10px]"
      scrollWheelZoom={false}
    >
      <WheelZoom />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds properties={properties} selectedId={selectedId} circle={drawing ? null : circle} />
      <CircleDraw drawing={false} circle={drawing ? null : circle ?? null} onCircle={(next) => { setDrawing(false); onCircle?.(next); }} />
      <ShapeDraw drawing={drawing} shape={shape ?? null} onCanClose={setCanClose} closeShape={closeShape} onShape={(next) => { setDrawing(false); setCanClose(false); onShape?.(next); if (next) onCircle?.(null); }} />
      <PriceMarkers properties={properties} selectedId={selectedId} onSelect={onSelect} />
    </MapContainer>
      {onShape || onCircle ? (
        <div className="absolute top-3 right-3 z-[500] flex max-w-[240px] flex-col items-end gap-2">
          <button type="button" className="h-9 rounded bg-[#04427d] px-3 text-xs font-semibold text-white shadow" onClick={() => setDrawing((value) => !value)}>
            {drawing ? "Cancel" : "Draw tool"}
          </button>
          {shape?.length || circle ? (
            <button type="button" className="h-9 rounded bg-white px-3 text-xs font-semibold text-[#04427d] shadow" onClick={() => { onShape?.(null); onCircle?.(null); }}>
              Clear
            </button>
          ) : null}
          {drawing && canClose ? (
            <button type="button" className="h-9 rounded bg-[#04427d] px-3 text-xs font-semibold text-white shadow" onClick={() => closeShape.current?.()}>
              Close shape
            </button>
          ) : null}
          {drawing ? <p className="rounded bg-white/95 p-2 text-[11px] leading-snug text-[#243238] shadow">Tap each corner, then tap Close shape. You can also press and drag. Clear starts again.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

type MapCircle = { lat: number; lng: number; km: number };

function edgeOf(circle: MapCircle): [number, number] {
  const meters = Math.max(circle.km, 0.2) * 1000;
  const lat = circle.lat + meters / 111320;
  return [lat, circle.lng];
}

function handleIcon(label: string) {
  return L.divIcon({
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div data-circle-handle role="button" aria-label="${label}" style="width:32px;height:32px;border-radius:999px;border:3px solid #04427d;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></div>`,
  });
}

function CircleDraw({
  drawing,
  circle,
  onCircle,
}: {
  drawing: boolean;
  circle: MapCircle | null;
  onCircle?: (circle: MapCircle | null) => void;
}) {
  const map = useMap();
  const [draft, setDraft] = useState<MapCircle | null>(null);
  const onCircleRef = useRef(onCircle);
  useEffect(() => {
    onCircleRef.current = onCircle;
  }, [onCircle]);

  useEffect(() => {
    if (!drawing) return;
    const container = map.getContainer();
    map.dragging.disable();
    map.doubleClickZoom.disable();
    const previousTouchAction = container.style.touchAction;
    container.style.cursor = "crosshair";
    container.style.touchAction = "none";
    let start: L.LatLng | null = null;

    const pointFromClient = (clientX: number, clientY: number) => {
      const origin = container.getBoundingClientRect();
      return map.containerPointToLatLng(L.point(clientX - origin.left, clientY - origin.top));
    };
    const begin = (latlng: L.LatLng) => {
      start = latlng;
      setDraft({ lat: latlng.lat, lng: latlng.lng, km: 0.2 });
    };
    const moveTo = (latlng: L.LatLng) => {
      if (!start) return;
      setDraft({ lat: start.lat, lng: start.lng, km: Math.max(0.2, start.distanceTo(latlng) / 1000) });
    };
    const finish = (latlng: L.LatLng | null) => {
      if (!start) return;
      const origin = start;
      start = null;
      setDraft(null);
      if (!latlng) return;
      const km = Math.round((origin.distanceTo(latlng) / 1000) * 10) / 10;
      if (km < 0.3) return;
      onCircleRef.current?.({ lat: origin.lat, lng: origin.lng, km: Math.min(40, km) });
    };
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-circle-handle], button, a, input")) return;
      event.preventDefault();
      event.stopPropagation();
      begin(pointFromClient(event.clientX, event.clientY));
      container.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!start) return;
      event.preventDefault();
      moveTo(pointFromClient(event.clientX, event.clientY));
    };
    const up = (event: PointerEvent) => {
      if (!start) return;
      finish(pointFromClient(event.clientX, event.clientY));
    };
    container.addEventListener("pointerdown", down);
    container.addEventListener("pointermove", move);
    container.addEventListener("pointerup", up);
    container.addEventListener("pointercancel", up);
    return () => {
      container.removeEventListener("pointerdown", down);
      container.removeEventListener("pointermove", move);
      container.removeEventListener("pointerup", up);
      container.removeEventListener("pointercancel", up);
      map.dragging.enable();
      map.doubleClickZoom.enable();
      container.style.cursor = "";
      container.style.touchAction = previousTouchAction;
    };
  }, [drawing, map]);

  if (draft) {
    return (
      <Circle
        center={[draft.lat, draft.lng]}
        radius={draft.km * 1000}
        pathOptions={{ color: "#04427d", weight: 2, fillColor: "#04427d", fillOpacity: 0.12 }}
      />
    );
  }
  if (!circle || drawing) return null;
  return <CircleEditor circle={circle} onCircleRef={onCircleRef} />;
}

function CircleEditor({
  circle,
  onCircleRef,
}: {
  circle: MapCircle;
  onCircleRef: MutableRefObject<((circle: MapCircle | null) => void) | undefined>;
}) {
  const map = useMap();
  const { lat, lng, km } = circle;
  useEffect(() => {
    const shape = L.circle([lat, lng], {
      radius: km * 1000,
      color: "#04427d",
      weight: 2,
      fillColor: "#04427d",
      fillOpacity: 0.12,
    }).addTo(map);
    const center = L.marker([lat, lng], {
      draggable: true,
      icon: handleIcon("Move circle"),
      zIndexOffset: 800,
    }).addTo(map);
    const edge = L.marker(edgeOf({ lat, lng, km }), {
      draggable: true,
      icon: handleIcon("Resize circle"),
      zIndexOffset: 800,
    }).addTo(map);
    center.on("drag", () => {
      const next = center.getLatLng();
      shape.setLatLng(next);
      edge.setLatLng(edgeOf({ lat: next.lat, lng: next.lng, km: shape.getRadius() / 1000 }));
    });
    center.on("dragend", () => {
      const next = center.getLatLng();
      const km = Math.round((shape.getRadius() / 1000) * 10) / 10;
      onCircleRef.current?.({ lat: next.lat, lng: next.lng, km });
    });
    edge.on("drag", () => {
      const km = Math.max(0.3, shape.getLatLng().distanceTo(edge.getLatLng()) / 1000);
      shape.setRadius(km * 1000);
    });
    edge.on("dragend", () => {
      const next = shape.getLatLng();
      const km = Math.min(40, Math.max(0.3, Math.round((next.distanceTo(edge.getLatLng()) / 1000) * 10) / 10));
      onCircleRef.current?.({ lat: next.lat, lng: next.lng, km });
    });
    return () => {
      shape.remove();
      center.remove();
      edge.remove();
    };
  }, [lat, lng, km, map, onCircleRef]);
  return null;
}

type LatLng = { lat: number; lng: number };

function ShapeDraw({
  drawing,
  shape,
  onShape,
  onCanClose,
  closeShape,
}: {
  drawing: boolean;
  shape: LatLng[] | null;
  onShape?: (shape: LatLng[] | null) => void;
  onCanClose?: (open: boolean) => void;
  closeShape?: MutableRefObject<(() => void) | null>;
}) {
  const map = useMap();
  const [draft, setDraft] = useState<LatLng[]>([]);
  const [corners, setCorners] = useState<LatLng[]>([]);
  const onShapeRef = useRef(onShape);
  useEffect(() => {
    onShapeRef.current = onShape;
  }, [onShape]);
  useEffect(() => {
    if (!drawing) setCorners([]);
  }, [drawing]);
  useEffect(() => {
    onCanClose?.(drawing && corners.length >= 3);
    if (closeShape) {
      closeShape.current = corners.length >= 3 ? () => { onShapeRef.current?.(corners); setCorners([]); } : null;
    }
  }, [closeShape, corners, drawing, onCanClose]);

  useEffect(() => {
    if (!drawing) return;
    const container = map.getContainer();
    map.dragging.disable();
    map.doubleClickZoom.disable();
    const tap = (map as L.Map & { tap?: { disable: () => void; enable: () => void } }).tap;
    if (tap) tap.disable();
    const previousTouchAction = container.style.touchAction;
    container.style.cursor = "crosshair";
    container.style.touchAction = "none";
    let stroke: LatLng[] = [];
    let active = false;
    const pointFromClient = (clientX: number, clientY: number) => {
      const origin = container.getBoundingClientRect();
      const latlng = map.containerPointToLatLng(L.point(clientX - origin.left, clientY - origin.top));
      return { lat: latlng.lat, lng: latlng.lng };
    };
    const nearFirst = (point: LatLng, existing: LatLng[]) => {
      if (existing.length < 3) return false;
      const first = map.latLngToContainerPoint([existing[0].lat, existing[0].lng]);
      const next = map.latLngToContainerPoint([point.lat, point.lng]);
      return first.distanceTo(next) < 22;
    };
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, input")) return;
      event.preventDefault();
      event.stopPropagation();
      active = true;
      stroke = [pointFromClient(event.clientX, event.clientY)];
      setDraft(stroke);
      try { container.setPointerCapture(event.pointerId); } catch { /* already captured */ }
    };
    const move = (event: PointerEvent) => {
      if (!active) return;
      event.preventDefault();
      const next = pointFromClient(event.clientX, event.clientY);
      const last = stroke[stroke.length - 1];
      if (!last || map.distance([last.lat, last.lng], [next.lat, next.lng]) < 18 || stroke.length >= 80) return;
      stroke = [...stroke, next];
      setDraft(stroke);
    };
    const up = (event: PointerEvent) => {
      if (!active) return;
      active = false;
      const finished = stroke;
      stroke = [];
      setDraft([]);
      if (finished.length >= 3) {
        onShapeRef.current?.(finished);
        setCorners([]);
        return;
      }
      const point = finished[0];
      if (!point) return;
      setCorners((existing) => {
        if (nearFirst(point, existing)) {
          onShapeRef.current?.(existing);
          return [];
        }
        return [...existing, point].slice(0, 80);
      });
    };
    container.addEventListener("pointerdown", down, true);
    container.addEventListener("pointermove", move, true);
    container.addEventListener("pointerup", up, true);
    container.addEventListener("pointercancel", up, true);
    return () => {
      container.removeEventListener("pointerdown", down, true);
      container.removeEventListener("pointermove", move, true);
      container.removeEventListener("pointerup", up, true);
      container.removeEventListener("pointercancel", up, true);
      map.dragging.enable();
      map.doubleClickZoom.enable();
      if (tap) tap.enable();
      container.style.cursor = "";
      container.style.touchAction = previousTouchAction;
    };
  }, [drawing, map]);

  const preview = draft.length > 1 ? draft : corners;
  if (drawing && preview.length > 1) {
    return (
      <>
        <Polyline positions={preview.map((point) => [point.lat, point.lng])} pathOptions={{ color: "#04427d", weight: 2 }} />
        {corners.length >= 3 ? (
          <Marker
            position={[corners[0].lat, corners[0].lng]}
            icon={handleIcon("Close shape")}
            eventHandlers={{ click: () => { onShapeRef.current?.(corners); setCorners([]); } }}
          />
        ) : null}
      </>
    );
  }
  if (!shape || shape.length < 3 || drawing) return null;
  return <ShapeEditor shape={shape} onShapeRef={onShapeRef} />;
}

function ShapeEditor({
  shape,
  onShapeRef,
}: {
  shape: LatLng[];
  onShapeRef: MutableRefObject<((shape: LatLng[] | null) => void) | undefined>;
}) {
  const positions = shape.map((point) => [point.lat, point.lng] as [number, number]);
  return (
    <>
      <Polygon positions={positions} pathOptions={{ color: "#04427d", weight: 2, fillColor: "#04427d", fillOpacity: 0.12 }} />
      {shape.map((point, index) => (
        <Marker
          key={`${point.lat}-${point.lng}-${index}`}
          position={[point.lat, point.lng]}
          draggable
          icon={handleIcon("Move corner")}
          eventHandlers={{
            dragend: (event) => {
              const next = event.target.getLatLng();
              const points = shape.map((item, itemIndex) => itemIndex === index ? { lat: next.lat, lng: next.lng } : item);
              onShapeRef.current?.(points);
            },
          }}
        />
      ))}
    </>
  );
}
