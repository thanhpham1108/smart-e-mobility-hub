import { distanceKm, hasCoordinates } from "../../../modules/hub-identity/hub-service.js";
import { hubMapView } from "../../shared/hub-map.js";
import { googleDirections } from "../../shared/hub-route.js";
import { e } from "../../shared/records.js";

export function hubDirections(hub, hubs, { travelMode, nearby = true } = {}) {
  const address = hub.address && hub.address !== hub.name ? hub.address : hub.area;
  const description = `<p><strong>${e(hub.name)}</strong></p>
    ${address ? `<p class="records-meta">${e(address)}</p>` : ""}`;
  if (!hasCoordinates(hub)) {
    return `${description}<p class="records-meta">Map coordinates are unavailable for this Hub.</p>`;
  }
  const nearbyHubs = nearby ? hubs.filter(other => {
    const distance = distanceKm(hub, other);
    return other.id !== hub.id && distance !== null && distance <= 0.8;
  }) : [];
  return `<figure class="rental-map">
    <figcaption>${description}
      ${nearbyHubs.length ? `<p class="records-meta">Nearby Hubs: ${nearbyHubs.map(other => e(other.name)).join(" · ")}</p>` : ""}
    </figcaption>
    ${hubMapView([hub, ...nearbyHubs], { label: `Map of ${hub.name}`, selectedId: hub.id, travelMode })}
  </figure>
  ${travelMode ? "" : `<a class="button button--secondary" target="_blank" rel="noopener"
    href="${e(googleDirections([hub.longitude, hub.latitude], "walking"))}">Walking directions</a>`}`;
}
