import { hasCoordinates } from "../../modules/hub-identity/hub-service.js";
import { escapeHtml } from "./components.js";

const mapSlots = new WeakMap();
const mapStyle = "https://tiles.openfreemap.org/styles/liberty";
const libraryUrl = "https://unpkg.com/maplibre-gl@5.24.0/dist/";
let library;

function loadMapLibrary() {
  library ??= Promise.all([
    loadAsset(Object.assign(document.createElement("link"), {
      rel: "stylesheet", href: libraryUrl + "maplibre-gl.css",
      integrity: "sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK"
    })),
    loadAsset(Object.assign(document.createElement("script"), {
      src: libraryUrl + "maplibre-gl.js",
      integrity: "sha384-5+cfbwT0iiub6VsQAdn6yz16nr6sDiQoHx6tm4O8OVYXHYOxcffFmCJBL0dgdvGp"
    }))
  ]).then(() => window.maplibregl);
  return library;
}

function loadAsset(element) {
  element.crossOrigin = "anonymous";
  return new Promise((resolve, reject) => {
    element.addEventListener("load", resolve, { once: true });
    element.addEventListener("error", reject, { once: true });
    document.head.append(element);
  });
}

export function hubMapView(hubs, { label, selectedId, selectable = false }) {
  const points = hubs.filter(hasCoordinates).map(({ id, name, longitude, latitude }) =>
    ({ id, name, coordinates: [longitude, latitude] }));
  if (!points.length) return "";
  const settings = escapeHtml(JSON.stringify({ points, selectable, label }));
  return `<section class="hub-street-map" aria-label="${escapeHtml(label)}"
    data-hub-map="${settings}" data-selected-hub="${escapeHtml(selectedId ?? "")}">
    <div class="hub-street-map__canvas" data-map-canvas></div>
    ${points.length > 1 ? '<button type="button" class="hub-street-map__overview" hidden>Fit map</button>' : ""}
    <p class="hub-street-map__status" role="status">Loading street map…</p>
  </section>`;
}

async function mountMap(slot, state) {
  const status = slot.querySelector(".hub-street-map__status");
  try {
    const { Map: StreetMap, NavigationControl, Marker, LngLatBounds } = await loadMapLibrary();
    if (state.disposed) return;
    const { points, selectable, label } = JSON.parse(slot.dataset.hubMap);
    const map = new StreetMap({
      container: slot.querySelector("[data-map-canvas]"),
      style: mapStyle, center: points[0].coordinates, zoom: 16,
      minZoom: 9, maxZoom: 19, scrollZoom: false,
      dragRotate: false, pitchWithRotate: false,
      attributionControl: { compact: false }
    });
    state.map = map;
    map.getCanvas().setAttribute("aria-label", label);
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }));
    if (points.length > 1) {
      const bounds = points.reduce((bounds, point) => bounds.extend(point.coordinates), new LngLatBounds());
      const fitHubs = () => map.fitBounds(bounds, { padding: 34, maxZoom: 16, duration: 0 });
      const overview = slot.querySelector(".hub-street-map__overview");
      overview.addEventListener("click", fitHubs);
      overview.hidden = false;
      fitHubs();
    }
    state.markers = points.map(({ id, name, coordinates }) => {
      const element = document.createElement(selectable ? "button" : "span");
      element.className = "hub-street-map__marker";
      element.title = name;
      element.setAttribute("aria-label", name);
      if (selectable) {
        element.type = "button";
        element.addEventListener("click", () => {
          const choices = slot.closest("[data-hub-map-scope]").querySelectorAll("[data-hub-map-select]");
          [...choices].find(choice => choice.dataset.hubMapSelect === id)?.click();
        });
      }
      new Marker({ element }).setLngLat(coordinates).addTo(map);
      return { id, element, coordinates };
    });
    syncSelection(slot, state);
    map.once("load", () => { status.hidden = true; });
    map.on("error", () => {
      if (!map.isStyleLoaded()) status.textContent = "Street map unavailable. You can still use the Hub details.";
    });
    state.resize = new ResizeObserver(() => map.resize());
    state.resize.observe(slot);
  } catch {
    status.textContent = "Street map unavailable. You can still use the Hub details.";
  }
}

function syncSelection(slot, state) {
  const selectedId = slot.dataset.selectedHub;
  for (const { id, element, coordinates } of state.markers ?? []) {
    const selected = id === selectedId;
    element.classList.toggle("is-selected", selected);
    if (element.tagName === "BUTTON") element.setAttribute("aria-pressed", String(selected));
    if (selected && state.selectedId && state.selectedId !== selectedId) {
      state.map.jumpTo({ center: coordinates, zoom: Math.max(state.map.getZoom(), 15) });
    }
  }
  state.selectedId = selectedId;
}

// The data store can refresh while someone is using the map. Reuse its canvas and viewport.
export function renderWithHubMap(root, markup) {
  const previous = mapSlots.get(root);
  const mapFocus = previous?.slot.contains(document.activeElement) ? document.activeElement : null;
  root.innerHTML = markup;
  const slot = root.querySelector("[data-hub-map]");
  if (slot && previous?.slot.dataset.hubMap === slot.dataset.hubMap) {
    previous.slot.dataset.selectedHub = slot.dataset.selectedHub;
    slot.replaceWith(previous.slot);
    syncSelection(previous.slot, previous);
    mapFocus?.focus({ preventScroll: true });
    return;
  }
  disposeHubMap(root);
  if (slot) {
    const state = { slot };
    mapSlots.set(root, state);
    mountMap(slot, state);
  }
}

export function disposeHubMap(root) {
  const state = mapSlots.get(root);
  if (!state) return;
  state.disposed = true;
  state.resize?.disconnect();
  state.map?.remove();
  mapSlots.delete(root);
}
