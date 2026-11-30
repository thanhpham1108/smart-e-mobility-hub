import { distanceKm, hasCoordinates } from "../../../../modules/hub-identity/hub-service.js";
import { hubMapView } from "../../../shared/hub-map.js";
import { e } from "../../../shared/records.js";

export function hubMap(hub, hubs) {
  const address = hub.address && hub.address !== hub.name ? hub.address : hub.area;
  const description = `<p><strong>${e(hub.name)}</strong></p>
    ${address ? `<p class="records-meta">${e(address)}</p>` : ""}`;
  if (!hasCoordinates(hub)) {
    return `${description}<p class="records-meta">Map coordinates are unavailable for this Hub.</p>`;
  }
  const directions = new URL("https://www.google.com/maps/dir/");
  directions.search = new URLSearchParams({
    api: "1", destination: `${hub.latitude},${hub.longitude}`, travelmode: "walking"
  });
  const nearby = hubs.filter(other => {
    const distance = distanceKm(hub, other);
    return other.id !== hub.id && distance !== null && distance <= 0.8;
  });
  return `<figure class="rental-map">
    ${hubMapView([hub, ...nearby], { label: `Map of ${hub.name}`, selectedId: hub.id })}
    <figcaption>${description}
      ${nearby.length ? `<p class="records-meta">Nearby Hubs: ${nearby.map(other => e(other.name)).join(" · ")}</p>` : ""}
    </figcaption>
  </figure>
  <a class="button button--secondary" href="${e(directions.href)}" target="_blank" rel="noopener">Walking directions</a>`;
}
