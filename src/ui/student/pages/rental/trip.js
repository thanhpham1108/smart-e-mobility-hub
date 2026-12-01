import { actionForm, e, field, panel, timeLabel } from "../../../shared/records.js";
import { chargeIndicator } from "../../../shared/charge-indicator.js";
import { filterPicker } from "../../../shared/filter-picker.js";
import { vehicleTravelMode } from "../../../shared/hub-route.js";
import { facts, heading, hubName, link, missing, rentalUrl, statusBadge } from "./components.js";
import { hubDirections } from "../../components/hub-directions.js";

export async function returnOptions({ tripId, hubId }, { api, memory }) {
  memory.returnHubId = hubId;
  const result = await api.read("rental.returnOptions", { tripId, hubId });
  memory.returnOptions = result.ok ? result.data : null;
  return { ...result, readOnly: true, message: result.ok ? "" : result.message };
}

export function trip({ demoTime, hubs, trips, vehicles }, id, memory) {
  const record = trips.find(row => row.tripId === id);
  if (!record) return missing("Trip unavailable", "This trip could not be found in your rentals.");
  const vehicle = vehicles.find(row => row.vehicleId === record.vehicleId);
  const active = record.status === "ACTIVE";
  const minutes = Math.max(0, Math.floor((Date.parse(record.endTime ?? demoTime) - Date.parse(record.startTime)) / 60000));
  const tripId = `<input type="hidden" name="tripId" value="${e(id)}">`;
  const operational = hubs.filter(hub => hub.status === "Operational");
  const returnHub = hubs.find(hub => hub.id === (record.endHubId ?? memory.returnHubId));
  const hubOptions = [["", "Select a Hub"], ...operational.map(hub => [hub.id, hub.name])];
  const spaces = memory.returnOptions?.spaces ?? [];
  const spaceOptions = [["", "Select a parking slot"], ...spaces.map(space => [space.spaceId, space.spaceId])];
  const returnForm = actionForm("rental.returnOptions", tripId + filterPicker({ name: "hubId", label: "Return Hub", icon: "pin",
    choices: hubOptions, value: memory.returnHubId, required: true }), "Check parking slots") +
    (spaces.length ? actionForm("rental.return", tripId + filterPicker({ name: "parkingSpaceId",
      label: "Parking slot at " + hubName(hubs, memory.returnOptions.hubId), icon: "parking",
      choices: spaceOptions, required: true }), "Complete return")
      : memory.returnOptions ? "<p>No return slots are available at this Hub. Choose another Hub.</p>" : "");
  const report = actionForm("incident.report", tripId + `<input type="hidden" name="vehicleId" value="${e(record.vehicleId)}">` +
    field("description", "Describe the problem", `<textarea name="{{name}}" rows="3" required maxlength="1000">${e(memory.problemDescription)}</textarea>`), "Submit report");
  return heading(active ? "Active trip & return" : "Trip complete",
    active ? "Select an available Hub and parking slot to return your vehicle." : "Review your completed rental.") + `
    <div class="rental-layout">
      <div class="rental-stack">
        ${panel(vehicle?.name ?? record.vehicleId, statusBadge(record.status) + facts([
          ["Vehicle ID", record.vehicleId], ["Pickup Hub", hubName(hubs, record.startHubId)],
          ["Pickup time", timeLabel(record.startTime)],
          ...(active ? [["Charge remaining", vehicle?.batteryLevel, chargeIndicator]]
            : [["Return Hub", hubName(hubs, record.endHubId)], ["Return time", timeLabel(record.endTime)],
               ["Parking slot", record.returnParkingSpaceId ?? "Unavailable"],
               ["Condition at return", record.returnCondition === "FAULTED" ? "Faulted" :
                 record.returnCondition === "OPERATIONAL" ? "Operational" : "Unavailable"]]),
          ["Duration", minutes + " min"], ["Distance", record.distanceKm == null ? "Unavailable" : record.distanceKm + " km"]
        ]))}
        ${returnHub ? panel("Return location", hubDirections(returnHub, hubs, {
          travelMode: active ? vehicleTravelMode(vehicle?.vehicleType) : undefined
        })) : ""}
        ${!active ? link("Back to my rentals", rentalUrl("history")) : ""}
      </div>
      <aside class="rental-stack">
        ${active ? panel("Return vehicle", `<p>Park in the selected slot before confirming the simulated lock.</p>
          <p>Vehicle condition ${statusBadge(vehicle?.condition ?? "Unavailable")}</p>` + returnForm) : ""}
        ${active ? panel("Report a vehicle issue", (memory.incidentId
          ? `<p role="status">Report saved. Incident reference <strong>${e(memory.incidentId)}</strong></p>` : "") + report) : ""}
      </aside>
    </div>`;
}
