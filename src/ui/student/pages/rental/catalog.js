import { button, e, input, panel } from "../../../shared/records.js";
import { badge } from "../../../shared/components.js";
import { filterPicker } from "../../../shared/filter-picker.js";
import { vehiclePhotoCredits } from "../../../shared/vehicle-photo.js";
import { findAlternativeHubs } from "../../../../modules/hub-identity/hub-service.js";
import { bookable, heading, vehicleRow, vehicleType } from "./components.js";

export function filterCatalog(input, { memory }) {
  memory.filters = input;
  return { ok: true, readOnly: true, message: "" };
}

export function clearFilters(input, { memory }) {
  memory.filters = {};
  return { ok: true, readOnly: true, message: "" };
}

export function catalog({ hubs, vehicles }, id, { filters = {} }) {
  const filter = `<form class="records-form rental-filter" data-operation="rental.filter">
    ${filterPicker({ name: "hubId", label: "Pickup Hub", value: filters.hubId, icon: "pin",
      choices: [["", "All Hubs"], ...hubs.map(hub => [hub.id, hub.name])] })}
    ${filterPicker({ name: "vehicleType", label: "Vehicle type", value: filters.vehicleType, icon: "grid",
      choices: [["", "All types"], ...["ELECTRIC_BICYCLE", "ELECTRIC_MOTORCYCLE", "CAR"].map(type => [type, vehicleType(type), type])] })}
    ${input("minBattery", "Minimum battery (%)", `type="number" min="0" max="100" value="${e(filters.minBattery ?? 0)}"`)}
    <div class="rental-filter-actions">
      <button type="submit" class="button button--primary">Search</button>
      ${button("Clear filters", "rental.clearFilters")}
    </div>
  </form>`;
  const matches = vehicles.filter(vehicle =>
    (!filters.hubId || vehicle.currentHubId === filters.hubId) &&
    (!filters.vehicleType || vehicle.vehicleType === filters.vehicleType) &&
    vehicle.batteryLevel >= Number(filters.minBattery || 0));
  const alternatives = findAlternativeHubs(hubs, filters.hubId, hub => vehicles.some(vehicle =>
    bookable(vehicle, hubs) && vehicle.currentHubId === hub.id &&
    (!filters.vehicleType || vehicle.vehicleType === filters.vehicleType) &&
    vehicle.batteryLevel >= Number(filters.minBattery || 0)));
  const alternativeLinks = alternatives.map(hub => button(hub.name, "rental.filter", { ...filters, hubId: hub.id })).join(" ");
  const hubRows = hubs.map(hub => {
    const available = vehicles.filter(vehicle => vehicle.currentHubId === hub.id && bookable(vehicle, hubs)).length;
    const selected = hub.id === filters.hubId;
    const nextFilters = { ...filters, hubId: selected ? "" : hub.id };
    return `<li><button type="button" class="rental-hub" aria-pressed="${selected}"
      data-operation="rental.filter" data-input="${e(JSON.stringify(nextFilters))}">
      <span class="rental-hub__pin" aria-hidden="true"></span>
      <span class="rental-hub__name">${e(hub.name)}</span>
      ${badge(`${available} available`, available ? "positive" : "neutral")}
    </button></li>`;
  }).join("");
  return heading("Find a shared vehicle", "Search e-bikes, e-scooters and electric cars by Hub.") + `
    <div class="rental-layout">
      <div class="rental-stack">
        ${panel("Filter vehicles", filter)}
        <h2 class="rental-results" id="rental-results">${matches.length} ${matches.length === 1 ? "vehicle" : "vehicles"} found</h2>
        ${matches.length ? `<ul class="rental-vehicles" aria-labelledby="rental-results">${matches.map(vehicle => vehicleRow(vehicle, hubs, filters)).join("")}</ul>`
          : panel("No matching vehicles", "<p>Try another Hub, type, or battery level.</p>")}
        ${matches.some(vehicle => vehicle.photoKey) ? vehiclePhotoCredits() : ""}
        ${!matches.some(vehicle => bookable(vehicle, hubs)) && alternatives.length ? panel("Try another Hub", alternativeLinks) : ""}
      </div>
      <aside class="card rental-hub-directory" aria-labelledby="rental-hubs-title">
        <header class="rental-hub-directory__header">
          <h2 id="rental-hubs-title">Campus Hubs</h2>
        </header>
        <ul class="rental-hubs">${hubRows}</ul>
        <a class="rental-hub-directory__link" href="#/student/hubs">View all Hubs <span aria-hidden="true">→</span></a>
      </aside>
    </div>`;
}
