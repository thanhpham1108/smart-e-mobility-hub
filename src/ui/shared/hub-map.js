import { hasCoordinates } from "../../modules/hub-identity/hub-service.js";
import { escapeHtml } from "./components.js";
import { googleDirections, mountRouteGuide } from "./hub-route.js";
import { playMotion, reducedMotion } from "./motion.js";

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

export function hubMapView(hubs, { label, selectedId, selectable = false, travelMode }) {
  const points = hubs.filter(hasCoordinates).map(({ id, name, longitude, latitude }) =>
    ({ id, name, coordinates: [longitude, latitude] }));
  if (!points.length) return "";
  const settings = escapeHtml(JSON.stringify({ points, selectable, label, travelMode }));
  return `<section aria-label="${escapeHtml(label)}"
    data-hub-map="${settings}" data-selected-hub="${escapeHtml(selectedId ?? "")}">
    <div class="hub-street-map">
      <div class="hub-street-map__canvas" data-map-canvas></div>
      ${travelMode || points.length > 1 ? `<button type="button" class="hub-street-map__overview" hidden>${travelMode ? "Fit route" : "Fit map"}</button>` : ""}
      <p class="hub-street-map__status" role="status">Loading street map…</p>
    </div>
    ${travelMode ? `<div class="hub-route-guide" data-route-guide>
      <div class="hub-route-guide__actions">
        <button class="button button--primary" type="button" disabled>Route from my location</button>
        <a class="button button--secondary" href="${escapeHtml(googleDirections(points[0].coordinates, travelMode))}"
          target="_blank" rel="noopener">Open Google Maps</a>
      </div>
      <p class="records-meta">Route requests share your location with <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">FOSSGIS routing</a>.</p>
      <p class="hub-route-guide__status" role="status"></p>
      <details hidden><summary>Turn-by-turn directions</summary><ol></ol></details>
    </div>` : ""}
  </section>`;
}

async function mountMap(slot, state) {
  const status = slot.querySelector(".hub-street-map__status");
  try {
    const mapLibrary = await loadMapLibrary();
    const { Map: StreetMap, NavigationControl, Marker, LngLatBounds } = mapLibrary;
    if (state.disposed) return;
    const { points, selectable, label, travelMode } = JSON.parse(slot.dataset.hubMap);
    const canvas = slot.querySelector("[data-map-canvas]");
    const map = new StreetMap({
      container: canvas,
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
      const fitHubs = duration => map.fitBounds(bounds, { padding: 34, maxZoom: 16, duration, linear: true });
      if (!travelMode) {
        const overview = slot.querySelector(".hub-street-map__overview");
        overview.addEventListener("click", () => fitHubs(reducedMotion() ? 0 : 480));
        overview.hidden = false;
      }
      fitHubs(0);
    }
    state.markers = points.map(({ id, name, coordinates }) => {
      const element = document.createElement(selectable ? "button" : "span");
      element.className = "hub-street-map__marker";
      element.title = name;
      element.setAttribute("aria-label", name);
      const ring = document.createElement("span");
      ring.className = "hub-street-map__pulse";
      ring.setAttribute("aria-hidden", "true");
      element.append(ring);
      if (selectable) {
        element.type = "button";
        element.addEventListener("click", () => {
          const choices = slot.closest("[data-hub-map-scope]").querySelectorAll("[data-hub-map-select]");
          [...choices].find(choice => choice.dataset.hubMapSelect === id)?.click();
        });
      }
      new Marker({ element }).setLngLat(coordinates).addTo(map);
      return { id, element, coordinates, ring };
    });
    syncSelection(slot, state);
    map.once("load", () => {
      status.hidden = true;
      if (travelMode) state.cancelRoute = mountRouteGuide(slot, map, mapLibrary, points[0].coordinates, travelMode);
    });
    map.on("error", () => {
      if (!map.isStyleLoaded()) status.textContent = "Street map unavailable. You can still use the Hub details.";
    });
    state.resize = new ResizeObserver(() => map.resize());
    state.resize.observe(canvas);
  } catch {
    status.textContent = "Street map unavailable. You can still use the Hub details.";
  }
}

function syncSelection(slot, state) {
  const selectedId = slot.dataset.selectedHub;
  for (const { id, element, coordinates, ring } of state.markers ?? []) {
    const selected = id === selectedId;
    element.classList.toggle("is-selected", selected);
    if (element.tagName === "BUTTON") element.setAttribute("aria-pressed", String(selected));
    if (selected && state.selectedId && state.selectedId !== selectedId) {
      const view = { center: coordinates, zoom: Math.max(state.map.getZoom(), 15) };
      if (reducedMotion()) state.map.jumpTo(view);
      else {
        state.map.easeTo({ ...view, duration: 480 });
        playMotion(ring, [{ opacity: .95, transform: "scale(1)" }, { opacity: 0, transform: "scale(2.6)" }], 480);
      }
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
  state.cancelRoute?.();
  state.resize?.disconnect();
  state.map?.remove();
  mapSlots.delete(root);
}
