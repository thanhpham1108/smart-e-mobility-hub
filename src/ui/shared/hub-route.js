import { reducedMotion } from "./motion.js";

const routeModes = {
  walking: "pedestrian",
  driving: "auto",
  bicycling: "bicycle",
  "two-wheeler": "motor_scooter"
};

function currentLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(({ coords }) =>
      resolve({ latitude: coords.latitude, longitude: coords.longitude }), reject,
    { timeout: 10000, maximumAge: 30000 });
  });
}

// Valhalla encodes each coordinate as the delta from the preceding point, at six decimal places.
function decodeShape(shape) {
  const points = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  function readDelta() {
    let value = 0;
    let shift = 0;
    for (; index < shape.length && shift < 30; shift += 5) {
      const byte = shape.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) break;
      value += (byte & 31) * 2 ** shift;
      if (byte < 32) return value % 2 ? -(value + 1) / 2 : value / 2;
    }
    throw new Error("Invalid route geometry");
  }
  while (index < shape.length) {
    lat += readDelta();
    lon += readDelta();
    points.push([lon / 1e6, lat / 1e6]);
  }
  return points;
}

async function fetchRoute(origin, [lon, lat], mode, signal) {
  const response = await fetch("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": "thanhpham1108.github.io/smart-e-mobility-hub"
    },
    body: JSON.stringify({
      locations: [{ lat: origin.latitude, lon: origin.longitude }, { lat, lon }],
      costing: routeModes[mode],
      units: "kilometers",
      language: "en-US"
    }),
    signal
  });
  if (!response.ok) throw new Error("Route unavailable");
  const { trip } = await response.json();
  const leg = trip?.legs?.[0];
  const { length, time } = trip?.summary ?? {};
  if (trip?.status !== 0 || typeof leg?.shape !== "string" || !Number.isFinite(length) || !Number.isFinite(time)) {
    throw new Error("Route unavailable");
  }
  const coordinates = decodeShape(leg.shape);
  if (coordinates.length < 2) throw new Error("Route unavailable");
  return { coordinates, length, time, steps: (leg.maneuvers ?? []).map(step => step.instruction).filter(Boolean) };
}

export function vehicleTravelMode(vehicleType) {
  if (vehicleType === "ELECTRIC_BICYCLE") return "bicycling";
  if (vehicleType === "MOTORCYCLE" || vehicleType === "ELECTRIC_MOTORCYCLE") return "two-wheeler";
  return "driving";
}

export function googleDirections([longitude, latitude], mode) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.search = new URLSearchParams({
    api: "1", destination: `${latitude},${longitude}`, travelmode: mode, dir_action: "navigate"
  });
  return url.href;
}

export function mountRouteGuide(slot, map, { Marker, LngLatBounds }, destination, mode) {
  const controls = slot.querySelector("[data-route-guide]");
  const trigger = controls.querySelector("button");
  const status = controls.querySelector("[role=status]");
  const instructions = controls.querySelector("details");
  const stepList = instructions.querySelector("ol");
  const refit = slot.querySelector(".hub-street-map__overview");
  const sourceId = "hub-directions";
  const outlineId = sourceId + "-outline";
  const routeColor = getComputedStyle(slot).getPropertyValue("--color-primary-dark").trim();
  const origin = document.createElement("span");
  origin.className = "hub-street-map__marker hub-street-map__marker--origin";
  origin.title = "Your location";
  const originMarker = new Marker({ element: origin });
  let routeBounds;
  let request;
  let traceFrame;

  function traceRoute() {
    cancelAnimationFrame(traceFrame);
    const layers = [[outlineId, "#ffffff"], [sourceId, routeColor]];
    const started = performance.now();
    function draw(now) {
      const progress = reducedMotion() ? 1 : Math.max(.001, (now - started) / 650);
      for (const [layer, color] of layers) {
        map.setPaintProperty(layer, "line-gradient", progress >= 1 ? null
          : ["step", ["line-progress"], color, progress, "rgba(0,0,0,0)"]);
      }
      if (progress < 1) traceFrame = requestAnimationFrame(draw);
    }
    draw(started);
  }

  trigger.disabled = false;
  refit.addEventListener("click", () => {
    if (routeBounds) map.fitBounds(routeBounds, { padding: 42, maxZoom: 17, linear: true, duration: reducedMotion() ? 0 : 480 });
  });
  trigger.addEventListener("click", async () => {
    request = new AbortController();
    const { signal } = request;
    trigger.disabled = true;
    status.textContent = "Finding your location…";
    let timeout;
    try {
      const location = await currentLocation();
      if (signal.aborted) return;
      status.textContent = "Finding a route…";
      timeout = setTimeout(() => request.abort(), 12000);
      const route = await fetchRoute(location, destination, mode, signal);
      if (signal.aborted) return;
      const start = [location.longitude, location.latitude];
      const line = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: route.coordinates } };
      const source = map.getSource(sourceId);
      if (source) {
        source.setData(line);
      } else {
        map.addSource(sourceId, { type: "geojson", data: line, lineMetrics: true });
        const layout = { "line-cap": "round", "line-join": "round" };
        map.addLayer({ id: outlineId, source: sourceId, type: "line", layout,
          paint: { "line-color": "#ffffff", "line-width": 8 } });
        map.addLayer({ id: sourceId, source: sourceId, type: "line", layout,
          paint: { "line-color": routeColor, "line-width": 5 } });
      }
      traceRoute();
      originMarker.setLngLat(start).addTo(map);
      routeBounds = route.coordinates.reduce((bounds, point) => bounds.extend(point),
        new LngLatBounds(start, start).extend(destination));
      refit.hidden = false;
      refit.click();
      status.textContent = `${route.length < 1 ? Math.round(route.length * 1000) + " m" : route.length.toFixed(1) + " km"} · about ${Math.max(1, Math.round(route.time / 60))} min`;
      stepList.replaceChildren(...route.steps.map(step => {
        const item = document.createElement("li");
        item.textContent = step;
        return item;
      }));
      instructions.hidden = !route.steps.length;
      trigger.textContent = "Update route";
    } catch (error) {
      if (!slot.isConnected) return;
      if (error?.code === 1) {
        status.textContent = "Location permission was denied. Allow access in your browser or open Google Maps.";
      } else if (error?.code === 2 || error?.code === 3 || error?.message === "Location unavailable") {
        status.textContent = "Your current location is unavailable. Try again or open Google Maps.";
      } else {
        status.textContent = routeBounds
          ? "Couldn’t update directions. The map still shows your previous route."
          : "Couldn’t find a route. Try again or open Google Maps.";
      }
    } finally {
      clearTimeout(timeout);
      trigger.disabled = false;
    }
  });
  return () => {
    request?.abort();
    cancelAnimationFrame(traceFrame);
  };
}
