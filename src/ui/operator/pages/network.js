import { pageHeader, statCard } from "../../shared/components.js";
import { chargeIndicator } from "../../shared/charge-indicator.js";
import { filterPicker } from "../../shared/filter-picker.js";
import { toLocalInput, fromLocalInput } from "../../shared/records.js";
import { hubMapView } from "../../shared/hub-map.js";
import { e, time, status, empty, panel, act, input, mountFleetView } from "../fleet-components.js";
import { operationalAlerts } from "../../../modules/fleet-incident/service.js";

export function mount(root, context) {
  return mountFleetView(root, context, { hub: "ktx-a", telemetryType: "vehicle", lastEvent: null }, (data, ui) => {
    const alerts = operationalAlerts(data);
    const hub = data.hubs.find(h => h.id === ui.hub) ?? data.hubs[0];
    const map = hubMapView(data.hubs, { label: "Map of all Mobility Hubs", selectedId: hub.id, selectable: true });
    const vehicles = data.vehicles.filter(v => v.currentHubId === hub.id);
    const points = data.chargingPoints.filter(p => p.hubId === hub.id);
    const occupied = data.hubs.reduce((n, h) => n + h.parkingTotal - h.parkingFree, 0);
    const capacity = data.hubs.reduce((n, h) => n + h.parkingTotal, 0);
    const pending = data.hubs.reduce((n, h) => n + (h.parkingPending ?? 0), 0);
    const type = ui.telemetryType;
    const observationFilter = filterPicker({ name: "type", label: "Observation type", value: type,
      choices: [["vehicle", "Shared vehicle"], ["point", "Charging point"], ["parking", "Parking occupancy"]] });
    const observationFields = {
      vehicle: () => `
        ${filterPicker({ name: "vehicleId", label: "Shared vehicle", icon: "grid",
          choices: data.vehicles.map(vehicle => [vehicle.vehicleId, vehicle.name, vehicle.vehicleType]) })}
        ${input("batteryPercent", "Observed charge (%)", 'type="number" min="0" max="100" value="75" required')}
        ${filterPicker({ name: "condition", label: "Observed condition", icon: "status",
          choices: [["OPERATIONAL", "Operational"], ["FAULTED", "Faulted"]] })}
        ${filterPicker({ name: "observedHubId", label: "Observed location", icon: "pin",
          choices: [["", "No location observation"], ...data.hubs.map(item => [item.id, item.name])] })}`,
      point: () => `
        ${filterPicker({ name: "pointId", label: "Charging point", icon: "bolt", choices: points.map(point => [point.pointId, point.pointId]) })}
        ${filterPicker({ name: "status", label: "Observed condition", icon: "status",
          choices: ["Operational", "Maintenance", "Faulty", "Unknown"].map(value => [value, value]) })}`,
      parking: () => `<input type="hidden" name="hubId" value="${e(hub.id)}">
        ${input("occupiedCount", `Observed occupied spaces · ${hub.name}`, `type="number" min="0" max="${hub.parkingTotal}" value="${hub.parkingTotal - hub.parkingFree}" required`)}`
    };
    return `${pageHeader("Operations / Live network", "Network Overview", "A shared view of campus mobility, resource health and operational attention.", '<a class="button button--primary" href="#/operator/fleet">Plan redistribution</a>')}
      <div class="card fi-stats fi-stats--four fi-network-stats">${statCard("Available vehicles", data.hubs.reduce((n, h) => n + h.vehiclesFree, 0), `Across ${data.hubs.length} Mobility Hubs`)}${statCard("Parking utilization", capacity ? `${Math.round(occupied / capacity * 100)}%` : "—", `${occupied} of ${capacity} spaces occupied · ${pending} awaiting check-in`, "info")}${statCard("Active charging", data.hubs.reduce((n, h) => n + h.chargingActive, 0), `${data.hubs.reduce((n, h) => n + (h.chargingCommitted ?? h.chargingActive), 0)} points assigned or in use`, "info")}${statCard("Hubs to review", new Set(alerts.map(a => a.hubId).filter(Boolean)).size, `${alerts.length} operational alerts`, "warning")}</div>
      <div class="fi-columns fi-network">${panel("Mobility Hub network", `<div data-hub-map-scope>
        ${map}
        <ul class="fi-network-hubs" aria-label="Mobility Hubs">${data.hubs.map(h => `<li><button type="button" class="fi-hub ${h.id === hub.id ? "is-selected" : ""}"
          data-action="hub" data-id="${e(h.id)}" data-hub-map-select="${e(h.id)}" aria-pressed="${h.id === hub.id}">
          <span><strong>${e(h.name)}</strong><small>${h.vehiclesFree} vehicles · ${h.parkingFree} free spaces</small></span><span class="status-dot${h.freshness === "Live" ? "" : " status-dot--warning"}">${e(h.freshness)}</span></button></li>`).join("")}</ul>
        </div>`, status(data.hubs.every(h => h.freshness === "Live") ? "Live" : "Stale"))}
      ${panel("Operational attention", `<div class="fi-alerts">${alerts.length ? alerts.map(a => `<article class="fi-alert fi-alert--${a.kind}"><strong>${e(a.title)}</strong><p>${e(data.hubs.find(h => h.id === a.hubId)?.name ?? "Network")} · ${e(a.detail)}</p>${a.hubId ? act("Inspect Hub", "hub", `data-id="${e(a.hubId)}"`) : ""}</article>`).join("") : empty("Network is clear", "No alerts at the configured thresholds.")}</div>`)} </div>
      ${panel(`${hub.name} · Resource inspection`, `<div class="fi-detail-heading"><p>${e(hub.address ?? hub.area)} · Latest point observation ${time(hub.lastObservedAt)}</p>${status(hub.freshness)}</div><div class="fi-hub-metrics"><span><strong>${hub.vehiclesFree}</strong> rentable vehicles</span><span><strong>${hub.parkingAdmissionFree ?? hub.parkingFree}</strong> spaces available for arrivals now</span><span><strong>${hub.chargingFree}/${hub.chargingTotal}</strong> chargers available</span></div>
        <p class="fi-muted">${hub.parkingFree} physically free · ${hub.parkingPending ?? 0} bookings awaiting check-in</p>
        ${hub.parkingDiscrepancy ? `<div class="fi-callout">${e(hub.parkingDiscrepancy)} New parking admissions are blocked.</div>` : ""}
        <h3>Shared vehicles</h3>${vehicles.length ? `<div class="fi-resource-grid">${vehicles.map(v => { const obs = data.observations.find(o => o.resourceType === "vehicle" && o.resourceId === v.vehicleId); return `<article class="fi-resource"><div class="fi-detail-heading"><strong>${e(v.name)}</strong>${status(v.status)}</div><p>${e(v.vehicleId)} · ${chargeIndicator(v.batteryLevel)}</p><div class="fi-tags">${status(v.condition)}${v.chargingCommitted ? status("Charging committed") : ""}</div><small>Confirmed location: ${e(hub.name)}${v.status === "REDISTRIBUTING" && !v.parkingSpaceId ? " (departed; awaiting arrival)" : ""}<br>Parking space: ${e(v.parkingSpaceId ?? "None")}<br>Updated ${time(v.lastUpdated)}<br>${v.activeRestrictionIds.length} active restrictions</small>${obs?.discrepancy ? `<p class="fi-callout">${e(obs.discrepancy)}</p>` : ""}</article>`; }).join("")}</div>` : empty("No shared vehicles at this confirmed location")}
        <details><summary>Charging points (${points.length})</summary><div class="fi-resource-grid">${points.map(p => { const allocation = data.chargingAllocations.find(a => a.pointId === p.pointId); const req = data.chargingRequests.find(r => r.requestId === allocation?.requestId); return `<article class="fi-resource"><div class="fi-detail-heading"><strong>${e(p.pointId)}</strong>${status(p.status)}</div><p>${e(p.chargingVehicleType)} · ${req ? e(req.status) : "Unallocated"}</p><small>${p.activeRestrictionIds.length} active restrictions${p.reconciliationHold ? " · Reconciliation hold" : ""}<br>Observed ${time(p.statusObservedAt)}${req ? `<br>Request ${e(req.requestId)}<br>Vehicle ${e(req.vehicleId)}` : ""}</small></article>`; }).join("")}</div><a href="#/operator/charging?hub=${encodeURIComponent(hub.id)}">Open charging workspace →</a></details>`)}
      <div class="fi-columns">${panel("Telemetry simulator", `<p class="fi-muted">Send identified observations using the demo clock. Observations never confirm transfer arrivals or stop charging sessions.</p><form class="fi-inline" data-action="type">${observationFilter}<button class="button button--secondary">Select type</button></form>
        <form class="fi-form" data-action="telemetry" data-draft="telemetry-${type}-${e(hub.id)}"><input type="hidden" name="type" value="${type}">
        ${observationFields[type]()}
        ${input("observedAt", "Observed at (ICT)", `type="datetime-local" value="${toLocalInput(data.demoTime)}" required`)}
        ${type !== "parking" ? input("faultKey", "Fault reference (when faulty)", 'value="telemetry-fault" maxlength="80"') + input("description", "Observation note", 'maxlength="1000" placeholder="Optional symptom or field note"') : ""}
        <div class="fi-actions"><button class="button button--primary">Send observation</button>${act("Use current demo time", "clock")}</div><small>One new observation per resource timestamp. Advance the demo clock for subsequent observations.</small></form>
        ${ui.lastEvent ? `<div class="fi-review"><small>Last submitted event: ${e(ui.lastEvent.input.eventId)}</small>${act("Replay same event", "replay")}</div>` : ""}`)}
      ${panel("Recent event results", data.telemetryEvents.length ? `<div class="fi-events">${data.telemetryEvents.map(event => `<article class="fi-alert"><div class="fi-detail-heading"><strong>${e(event.resourceId)}</strong>${status(event.result?.status ?? event.kind)}</div><p>${e(event.result?.message ?? event.kind)}</p><small>${time(event.observedAt)}<br>${e(event.eventId)}</small></article>`).join("")}</div>` : empty("No observations yet", "Send a vehicle, point or occupancy observation and inspect its result here."))}</div>`;
  }, {
    hub(v, t) { t.state.hub = v.id; },
    type(v, t) { t.state.telemetryType = v.type; },
    clock(_, t, button) { const form = button.closest("form"); form.elements.observedAt.value = toLocalInput(t.store.readSnapshot().demoTime); },
    async telemetry({ type, observedAt, ...values }, t) {
      const event = { operation: `telemetry.${type}`, input: { ...values, observedAt: fromLocalInput(observedAt), eventId: crypto.randomUUID() } };
      t.state.lastEvent = event;
      await t.save(event.operation, event.input, "Observation recorded.");
    },
    async replay(_, t) { const event = t.state.lastEvent; const result = await t.save(event.operation, event.input); if (result.ok && result.data.duplicate) t.tell("Duplicate event acknowledged. No observation or incident was applied twice."); }
  });
}
