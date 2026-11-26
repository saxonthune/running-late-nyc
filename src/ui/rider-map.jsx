import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { createEffect, onCleanup } from "solid-js";
import { mapPolicy, legStroke } from "./map-policy.mjs";

const ll = ([x, y]) => [y, x];
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
};
export function RiderMap(props) {
  let map,
    base,
    streets,
    rail,
    trains,
    paths,
    optionRenderer,
    stationRenderer,
    observer,
    activeCells = new Set();
  const cache = new Map();
  const fit = (rows) =>
    map.fitBounds(
      L.latLngBounds(
        rows.flatMap((i) => i.legs.flatMap((l) => l.points.map(ll))),
      ),
      { padding: [35, 35], maxZoom: 15, animate: false },
    );
  async function showStreets() {
    streets.clearLayers();
    const bounds = map.getBounds();
    const cells = new Set();
    activeCells = cells;
    if (map.getZoom() < 13) return;
    for (
      let x = Math.max(-1857, Math.floor(bounds.getWest() * 25) - 1);
      x <= Math.min(-1842, Math.floor(bounds.getEast() * 25) + 1);
      x++
    )
      for (
        let y = Math.max(1012, Math.floor(bounds.getSouth() * 25) - 1);
        y <= Math.min(1023, Math.floor(bounds.getNorth() * 25) + 1);
        y++
      ) {
        const key = x + "_" + y;
        cells.add(key);
        if (!cache.has(key))
          cache.set(
            key,
            fetch("/data/map-streets/" + key + ".json")
              .then((r) => (r.ok ? r.json() : []))
              .catch(() => []),
          );
        cache.get(key).then((lines) => {
          if (activeCells !== cells || !lines.length) return;
          L.polyline(
            lines.map((line) => line.map(ll)),
            {
              pane: "streets",
              color: "#fffcf3",
              weight: 2.2,
              interactive: false,
            },
          ).addTo(streets);
        });
      }
  }
  function mount(el) {
    map = L.map(el, {
      minZoom: 10,
      maxZoom: 18,
      zoomControl: true,
      attributionControl: false,
      preferCanvas: true,
    }).setView(props.replay ? [40.686, -73.989] : [40.735, -73.992], 13);
    base = L.layerGroup().addTo(map);
    for (const [name, order] of [
      ["land", 240],
      ["streets", 250],
      ["network", 300],
      ["context", 340],
      ["options", 380],
      ["stations", 450],
    ]) {
      map.createPane(name).style.zIndex = order;
    }
    streets = L.layerGroup().addTo(map);
    rail = L.layerGroup().addTo(map);
    stationRenderer = L.svg({ pane: "stations", padding: 0.25 });
    optionRenderer = L.svg({ pane: "options", padding: 0.25 });
    trains = L.layerGroup().addTo(map);
    paths = L.layerGroup().addTo(map);
    fetch("/data/map.json")
      .then((r) => r.json())
      .then((data) => {
        if (!map) return;
        data.land.forEach((geometry) =>
          L.geoJSON(geometry, {
            pane: "land",
            interactive: false,
            style: { stroke: false, fillColor: "#e9e4d8", fillOpacity: 1 },
          }).addTo(base),
        );
        data.network.forEach((r) =>
          L.polyline(r.points.map(ll), {
            pane: "network",
            interactive: false,
            color: r.color,
            opacity: 0.48,
            weight: 3,
          }).addTo(base),
        );
      })
      .catch(() => {});
    map.on("zoomend", () =>
      rail.eachLayer((layer) => {
        if (!layer.getTooltip?.()) return;
        if (map.getZoom() >= 14) layer.openTooltip();
        else layer.closeTooltip();
      }),
    );
    map.on("moveend", showStreets);
    showStreets();
    observer = new ResizeObserver(() => map?.invalidateSize());
    observer.observe(el);
  }
  onCleanup(() => {
    observer?.disconnect();
    activeCells = null;
    map?.remove();
    map = null;
  });
  createEffect(
    () => [props.trains, props.plan],
    ([markers, plan]) => {
      trains.clearLayers();
      rail.clearLayers();
      if (!plan) {
        const positions = new Map();
        for (const train of markers) {
          const key = train.point.join(",");
          const n = positions.get(key) ?? 0;
          positions.set(key, n + 1);
          const icon = node("span", train.route, "train-badge");
          icon.style.background = train.unresolved ? "#67635f" : train.color;
          const label =
            (train.unresolved ? "Unmatched train " : "") +
            train.route +
            " to " +
            train.headsign +
            " at " +
            train.station +
            " (" +
            train.raw +
            ")";
          const marker = L.marker(ll(train.point), {
            title: label,
            alt: label,
            icon: L.divIcon({
              html: icon,
              className: "train-target",
              iconSize: [28, 28],
              iconAnchor: [
                14 - ((n % 3) - 1) * 12,
                14 + Math.floor(n / 3) * 15,
              ],
            }),
          }).addTo(trains);
          marker.on("click", () => props.onTrain(train));
        }
        return;
      }
      if (mapPolicy.showTrainLine)
        L.polyline(plan.trainLine.points.map(ll), {
          pane: "context",
          weight: 9,
          color: plan.trainLine.color,
          interactive: false,
        }).addTo(rail);
      if (mapPolicy.showTrainStops)
        for (const stop of plan.trainLine.stops) {
          L.circleMarker(ll(stop.point), {
            renderer: stationRenderer,
            pane: "stations",
            radius: 4,
            color: "#483e38",
            weight: 2,
            fillColor: "#fffaf0",
            fillOpacity: 1,
          })
            .bindTooltip(node("span", stop.name, ""), {
              permanent: map.getZoom() >= 14,
              direction: "top",
              className: "stop-name",
            })
            .addTo(rail);
        }
      const chosen =
        plan.itineraries.find((i) => i.id === plan.referenceItineraryId) ??
        plan.itineraries[0];
      fit([chosen]);
    },
  );
  createEffect(
    () => [props.plan, props.active],
    ([plan, id]) => {
      paths.clearLayers();
      if (!plan) return;
      const selected = plan.itineraries.find((i) => i.id === id);
      for (const option of [
        ...plan.itineraries.filter((i) => i !== selected),
        ...(selected ? [selected] : []),
      ]) {
        for (const leg of option.legs) {
          if (leg.mode === "wait" || leg.points.length < 2) continue;
          const active = option === selected;
          const path = L.polyline(leg.points.map(ll), {
            renderer: optionRenderer,
            pane: "options",
            color: legStroke(leg.mode, active),
            weight: active ? 6 : 4,
            opacity: active ? 1 : 0.7,
            dashArray: leg.mode === "walk" ? "3 6" : null,
            interactive: !active,
          }).addTo(paths);
          const element = path.getElement();
          if (element) {
            element.dataset.itinerary = option.id;
            element.dataset.selected = String(active);
            element.dataset.mode = leg.mode;
          }
          path.on("click", () => props.onSelect(option.id));
          if (active && mapPolicy.showSelectedLegChanges)
            L.circleMarker(ll(leg.points[0]), {
              renderer: optionRenderer,
              pane: "options",
              radius: 4,
              weight: 2,
              color: legStroke(leg.mode, true),
              fillColor: "#fff",
              fillOpacity: 1,
              interactive: false,
            }).addTo(paths);
        }
      }
      L.marker(ll(plan.destination.point), {
        interactive: false,
        icon: L.divIcon({
          html: node("span", "●", "door-symbol"),
          className: "door-marker",
          iconSize: [18, 18],
        }),
      }).addTo(paths);
    },
  );
  return (
    <section class="map rider-map" aria-label="New York City journey map">
      <div class="leaflet-surface" ref={mount}></div>
      {props.plan && (
        <div class="map-actions">
          <button onClick={() => fit(props.plan.itineraries)}>Show all</button>
          <button
            onClick={() =>
              fit([
                props.plan.itineraries.find((i) => i.id === props.active) ??
                  props.plan.itineraries[0],
              ])
            }
          >
            Fit selected
          </button>
        </div>
      )}
      <small class="credit">
        ©{" "}
        <a href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>
      </small>
    </section>
  );
}
