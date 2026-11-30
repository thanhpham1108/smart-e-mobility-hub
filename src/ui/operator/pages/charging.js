import { chargeIndicator } from "../../shared/charge-indicator.js";
import { badge, escapeHtml } from "../../shared/components.js";
import { filterPicker, syncFilterPicker } from "../../shared/filter-picker.js";
import { playMotion, revealPanel } from "../../shared/motion.js";
import {
  chargingCommand, chargingVehicleType, chargingWaitReason, getChargingOverview
} from "../../../modules/smart-charging/service.js";

const minute = 60_000;
const slot = 30 * minute;
const slotCount = 6;
const day = 24 * 60 * minute;
const commitmentStates = new Set(["Scheduled", "Charging", "Suspended"]);
const statusTones = { Scheduled: "info", Charging: "positive", Suspended: "warning" };
const activityTones = { ...statusTones, Confirmed: "info", "Checked In": "positive", Completed: "positive", Waiting: "warning" };
const pointGroups = [
  { type: "MOTORCYCLE", label: "Motorcycles", pointLabel: "Motorcycle points" },
  { type: "CAR", label: "Cars", pointLabel: "Car points" }
];
const pointStatusLabels = { Faulty: "Fault" };
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit"
});
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short", year: "numeric"
});
const dateInputFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
});
const percentInRange = (value, start, end) => Math.min(100, Math.max(0, (value - start) / (end - start) * 100));

function sessionChangeKey({ point, request, allocation }) {
  return escapeHtml([point.pointId, request.status, allocation.startTime, allocation.endTime].join("|"));
}

function dateKey(value) {
  const fields = Object.fromEntries(dateInputFormat.formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

function dayStart(date) {
  return Date.parse(`${date}T00:00:00+07:00`);
}

function time(value, now = value) {
  if (!Number.isFinite(new Date(value).getTime()) || value == null) return "—";
  const sameDay = dateFormat.format(new Date(value)) === dateFormat.format(new Date(now));
  const hours = timeFormat.format(new Date(value));
  return sameDay ? hours : `${dateFormat.format(new Date(value))}, ${hours}`;
}

function condition(point) {
  if (point.reconciliationHold) return "Reconciliation hold";
  if (["Maintenance", "Faulty"].includes(point.status)) return point.status;
  if (point.activeRestrictionIds?.length) return "Restricted";
  return point.status;
}

function pointRows(overview, sessions) {
  const requests = new Map(overview.requests.map(request => [request.requestId, request]));
  const commitments = new Map();
  for (const allocation of overview.allocations) {
    const request = requests.get(allocation.requestId);
    if (request && commitmentStates.has(request.status)) {
      commitments.set(allocation.pointId, { allocation, request });
    }
  }
  return overview.points.map(point => {
    const commitment = commitments.get(point.pointId);
    const pointSessions = sessions.filter(item => item.pointId === point.pointId);
    const session = commitment && pointSessions.find(item => item.sessionId === commitment.request.activeSessionId);
    const history = pointSessions.map(item => ({ ...item, requestStatus: requests.get(item.requestId)?.status }));
    const pointCondition = condition(point);
    const blockedHub = overview.hub.status !== "Operational";
    return { point, condition: blockedHub && pointCondition === "Operational" ? "Hub unavailable" : pointCondition,
      ...commitment, session, history };
  });
}

function toolbar(hubs, hubId, pointCount, range) {
  const filters = range ? [{ type: "all", label: "All points", count: pointCount }, ...pointGroups.map(group => ({
    ...group, count: range.rows.filter(row => chargingVehicleType(row.point) === group.type).length
  }))] : [];
  return `<div class="charging-panel charging-toolbar" role="group" aria-label="Schedule filters">
    <div class="charging-scope">
      ${filterPicker({ name: "hub", label: "Mobility Hub", value: hubId, icon: "pin", id: "charging-hub", focus: "hub",
        choices: hubs.map(hub => [hub.id, hub.name]) })}
    </div>
    ${range ? `<div class="charging-date-controls">
      <label for="charging-date">Date (ICT)</label>
      <div class="charging-date-input">
        <input id="charging-date" type="date" value="${range.date}" max="${range.today}" data-focus="date">
        ${range.date === range.today ? "" : '<button class="button button--secondary" type="button" data-today>Today</button>'}
      </div>
    </div>
    <div class="charging-point-controls">
      <span id="charging-filter-label">Vehicle type</span>
      <div class="charging-point-filters" role="group" aria-labelledby="charging-filter-label">
        ${filters.map(filter => `<button type="button" data-point-filter="${filter.type}"
          data-focus="point-filter-${filter.type}" aria-pressed="${range.pointFilter === filter.type}">
          ${filter.label} <small>${filter.count}</small>
        </button>`).join("")}
      </div>
    </div>` : ""}
  </div>`;
}

function metrics(rows, waiting, today, now) {
  const operational = rows.filter(row => row.condition === "Operational");
  const available = operational.filter(row => !row.allocation).length;
  const assigned = rows.filter(row => row.allocation).length;
  const capacity = [
    { label: "Available", count: available, kind: "available" },
    { label: "Assigned", count: operational.length - available, kind: "assigned" },
    { label: "Out of service", count: rows.length - operational.length, kind: "fault" }
  ];
  const cutoff = Date.parse(now);
  const start = dayStart(today);
  const sessionsToday = rows.flatMap(row => row.history)
    .filter(session => Date.parse(session.startedAt) >= start && Date.parse(session.startedAt) <= cutoff).length;
  const metrics = [
    ["Operational points", `${operational.length} / ${rows.length}`],
    ["Assigned requests", assigned],
    ["Waiting requests", waiting.length],
    ["Charging sessions today", sessionsToday]
  ];
  return `<section class="charging-panel charging-capacity" aria-labelledby="charging-capacity-heading">
    <div class="charging-capacity-main">
      <div class="charging-capacity-title">
        <h2 id="charging-capacity-heading">Available now</h2>
        <p><strong>${available}</strong> of ${rows.length} points</p>
      </div>
      <div class="charging-capacity-bar" aria-hidden="true">
        ${capacity.filter(item => item.count).map(item => `<span class="charging-capacity--${item.kind}" style="flex: ${item.count}"></span>`).join("")}
      </div>
      <ul class="charging-capacity-key" aria-label="Charging point breakdown">
        ${capacity.map(item => `<li><i class="charging-capacity--${item.kind}" aria-hidden="true"></i><strong>${item.count}</strong> ${item.label}</li>`).join("")}
      </ul>
    </div>
    <dl class="charging-metrics" aria-label="Hub charging summary">
      ${metrics.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}
    </dl>
  </section>`;
}

function requestActivity(state) {
  const bookings = (state.parkingBookings ?? []).map(booking => ({
    ...booking, id: booking.reservationId, kind: "Parking booking",
    start: booking.arrivalTime, end: booking.departureTime, receivedAt: booking.createdAt ?? booking.arrivalTime
  }));
  const requests = state.chargingRequests.map(request => ({
    ...request, id: request.requestId, kind: "Charging request",
    start: request.requestedStart, end: request.requestedEnd, receivedAt: request.acceptedAt ?? request.submittedAt
  }));
  return [...bookings, ...requests].sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt) || b.id.localeCompare(a.id));
}

function latestRequest(entry, hubs) {
  if (!entry) return "";
  const hub = hubs.find(item => item.id === entry.hubId);
  return `<section class="charging-panel charging-latest" aria-label="Latest request across all Hubs">
    <div><strong>Latest request</strong><span>${escapeHtml(entry.kind)} · ${escapeHtml(hub?.name ?? entry.hubId)}
      · ${escapeHtml(entry.vehicleName ?? entry.vehicleId)}</span></div>
    ${badge(entry.status, activityTones[entry.status])}
    <button class="text-button" type="button" data-open-activity>View activity</button>
  </section>`;
}

function activityPanel(entries, hubs, now) {
  const block = entries.slice(0, 10);
  return `<section class="charging-panel" id="charging-activity" aria-labelledby="charging-activity-heading">
    <div class="charging-panel-head"><div>
      <h2 id="charging-activity-heading" tabindex="-1">Recent requests across all Hubs</h2>
      <p>Parking bookings and charging requests are tracked separately.</p>
    </div><span class="charging-count">${block.length} of ${entries.length}</span></div>
    ${block.length ? `<table class="charging-queue charging-activity">
      <thead><tr><th scope="col">Request type</th><th scope="col">Vehicle / reference</th><th scope="col">Hub</th>
      <th scope="col">Requested window (ICT)</th><th scope="col">Status</th></tr></thead>
      <tbody>${block.map(entry => {
        const hub = hubs.find(item => item.id === entry.hubId);
        const query = new URLSearchParams({ hub: entry.hubId });
        if (entry.requestId) query.set("request", entry.requestId);
        return `<tr>
          <td data-label="Request type">${entry.kind}</td>
          <td data-label="Vehicle"><strong>${escapeHtml(entry.vehicleName ?? entry.vehicleId)}</strong>
            <small title="${escapeHtml(entry.id)}">${escapeHtml(entry.id)}</small>
            ${entry.parkingReservationId ? `<small>Parking ${escapeHtml(entry.parkingReservationId)}</small>` : ""}</td>
          <td data-label="Hub"><a class="text-button" href="#/operator/charging?${escapeHtml(query.toString())}">${escapeHtml(hub?.name ?? entry.hubId)}</a></td>
          <td data-label="Window">${time(entry.start, now)} – ${time(entry.end, now)}</td>
          <td data-label="Status">${badge(entry.status, activityTones[entry.status])}
            ${entry.status === "Waiting" && entry.queuePosition ? `<small>Queue #${entry.queuePosition}</small>` : ""}</td>
        </tr>`;
      }).join("")}</tbody>
    </table>` : '<p class="charging-empty">No parking bookings or charging requests have been recorded.</p>'}
  </section>`;
}

function timelineBar(row, scale, now, selectedId) {
  const { request, allocation, session } = row;
  const active = request.status !== "Scheduled";
  const actualStart = session?.startedAt ?? request.startedAt ?? allocation.startTime;
  const start = scale(active ? actualStart : allocation.startTime);
  const plannedEnd = scale(allocation.endTime);
  const current = scale(now);
  const end = Math.max(current, plannedEnd);
  const markerWidth = Math.min(4, 100 - start);
  const width = Math.max(end - start, markerWidth);
  const actual = active ? (current - start) / width * 100 : 0;
  const overdue = active && Date.parse(allocation.endTime) <= Date.parse(now);
  const label = `${request.vehicleId} · ${request.status}${overdue ? " · past planned end" : ""}`;
  const title = `${row.point.pointId} · ${label} · Planned end ${time(allocation.endTime, now)} ICT`;

  return `<button class="charging-bar charging-bar--${request.status.toLowerCase()}" type="button"
    style="--start:${start}%;--length:${width}%;--actual:${Math.max(0, actual)}%"
    data-allocation="${escapeHtml(allocation.allocationId)}" data-focus="allocation-${escapeHtml(allocation.allocationId)}"
    data-update-key="bar-${escapeHtml(allocation.allocationId)}" data-update-value="${sessionChangeKey(row)}"
    aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}" aria-controls="charging-session"
    aria-pressed="${allocation.allocationId === selectedId}"><span>${escapeHtml(request.vehicleId)}</span></button>`;
}

function historicalBar(session, scale, range, now) {
  const started = Date.parse(session.startedAt);
  const ended = session.endedAt ? Date.parse(session.endedAt) : Date.parse(now);
  if (started >= range.end || ended <= range.start || ended < started) return "";
  const start = scale(started);
  const length = scale(ended) - start;
  const label = session.endedAt ? session.requestStatus ?? "Ended" : "Charging session";
  const title = `${session.vehicleId} · ${label} · Started ${time(started, range.start)}${session.endedAt ? ` · Ended ${time(ended, range.start)}` : ""} ICT`;
  return `<span class="charging-bar charging-bar--history" style="--start:${start}%;--length:${length}%"
    data-update-key="history-${escapeHtml(session.sessionId)}" data-update-value="${escapeHtml(label)}"
    role="img" aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}"><span>${escapeHtml(session.vehicleId)} · ${escapeHtml(label)}</span></span>`;
}

function pointLane(row, { scale, start, end, now, live, selectedId, divisions }) {
  const operational = row.condition === "Operational";
  const state = operational ? row.request?.status ?? "Available" : row.condition;
  const status = pointStatusLabels[state] ?? state;
  const liveBar = live && row.allocation ? timelineBar(row, scale, now, selectedId) : "";
  const history = row.history.filter(session => !live || session.endedAt)
    .map(session => historicalBar(session, scale, { start, end }, now)).join("");
  const statusClass = operational ? state.toLowerCase() : "fault";
  const trackClass = live && !operational ? " charging-track--fault" : "";
  const showEmpty = !history && !liveBar && (!live || !operational);
  return `<div class="charging-lane">
    <div class="charging-lane-label">
      <strong>${escapeHtml(row.point.pointId)}</strong>
      <span>${live ? `<i class="charging-dot charging-dot--${statusClass}" aria-hidden="true"></i>${escapeHtml(status)} · ` : ""}${escapeHtml(row.point.ratedPowerKw)}&nbsp;kW</span>
    </div>
    <div class="charging-track${trackClass}">
      <div class="charging-track-grid" aria-hidden="true">${divisions}</div>
      ${history}${liveBar}
      ${showEmpty ? `<span class="charging-track-state">${live ? escapeHtml(status) : "No recorded session"}</span>` : ""}
    </div>
  </div>`;
}

function timeline(rows, now, selectedDate, today, selectedId, pointFilter) {
  const nowMs = Date.parse(now);
  const live = selectedDate === today;
  const midnight = dayStart(selectedDate);
  const start = live ? Math.max(midnight, Math.floor(nowMs / slot) * slot - 2 * slot) : midnight;
  const step = live ? slot : day / slotCount;
  const end = live ? Math.min(midnight + day, start + slotCount * slot) : midnight + day;
  const columns = Math.ceil((end - start) / step);
  const scale = value => percentInRange(new Date(value).getTime(), start, end);
  const divisions = "<span></span>".repeat(columns);
  const legend = live
    ? [["Charging", "charging"], ["Scheduled", "scheduled"], ["Suspended", "suspended"], ["Planned", "planned"], ["Completed / ended", "history"], ["Maintenance / Fault", "fault"]]
    : [["Recorded session", "history"]];
  const groups = pointGroups.map(group => ({
    ...group, rows: rows.filter(row => chargingVehicleType(row.point) === group.type)
  }));
  return `<section class="charging-panel charging-timeline-panel" aria-labelledby="charging-timeline-heading">
    <div class="charging-panel-head">
      <div><h2 id="charging-timeline-heading">Point timeline</h2><p>${live ? "Live schedule" : "Session history"} · ICT</p></div>
      <ul class="charging-legend" aria-label="Timeline legend">
        ${legend.map(([label, kind]) => `<li><i class="charging-key charging-key--${kind}" aria-hidden="true"></i>${label}</li>`).join("")}
      </ul>
    </div>
    <div class="charging-timeline-scroll" tabindex="0" role="region" aria-label="Charging point timeline" data-focus="timeline">
      <div class="charging-timeline${live ? " is-live" : ""}" data-time="${nowMs}" data-range-start="${start}" data-range-end="${end}"
        style="--now:${scale(now)}%;--slots:${columns}">
        <div class="charging-axis">
          <strong class="charging-lane-label">Charging point</strong>
          <div class="charging-axis-track">
            ${Array.from({ length: columns }, (_, index) => {
              const tick = new Date(start + index * step);
              return `<time datetime="${tick.toISOString()}">${timeFormat.format(tick)}</time>`;
            }).join("")}
            ${live ? `<span class="charging-now">Now ${time(now)}</span>` : ""}
          </div>
        </div>
        ${groups.filter(group => pointFilter === "all" || group.type === pointFilter).map(group => `
          <div class="charging-point-group"><span>${group.pointLabel} · ${group.rows.length}</span></div>
          ${group.rows.length ? group.rows.map(row => pointLane(row, { scale, start, end, now, live, selectedId, divisions })).join("")
            : '<p class="charging-empty">No charging points for this vehicle type.</p>'}
        `).join("")}
      </div>
    </div>
  </section>`;
}

function eventButton(label, kind, choice, primary = false) {
  return `<button type="button" class="button button--${primary ? "primary" : "secondary"}"
    data-event="${kind}" data-focus="event-${kind}-${choice ?? ""}"
    ${choice ? `data-choice="${choice}"` : ""}>${label}</button>`;
}

function sessionActions(row) {
  const { request } = row;
  if (request.status === "Scheduled") {
    if (request.vehicleCondition && request.vehicleCondition !== "OPERATIONAL") return "<p>Vehicle restricted by an active incident.</p>";
    if (request.parkingStatus && request.parkingStatus !== "Checked In") return "<p>Waiting for parking check-in.</p>";
    return row.condition === "Operational" ? eventButton("Confirm plug-in", "START", null, true) : "";
  }
  const stateAction = request.status === "Charging"
    ? eventButton("Suspend", "SUSPEND")
    : row.condition === "Operational" && (!request.vehicleCondition || request.vehicleCondition === "OPERATIONAL")
      ? eventButton("Resume", "RESUME") : "";
  const targetAction = request.status === "Charging"
    ? eventButton("Simulate target reached", "TARGET_REACHED", null, true) : "";
  return `${targetAction}${stateAction}${eventButton("Complete", "STOP", "COMPLETE")}${eventButton("Cancel", "STOP", "CANCEL")}`;
}

function sessionList(rows, selectedId) {
  const sessions = rows.filter(row => row.allocation);
  return `<section class="charging-panel" aria-labelledby="charging-session-list-heading">
    <div class="charging-panel-head">
      <h2 id="charging-session-list-heading">Assigned sessions</h2>
      <span class="charging-count">${sessions.length}</span>
    </div>
    ${sessions.length ? `<ul class="charging-session-list">${sessions.map(row => {
      const { point, request, allocation } = row;
      const id = escapeHtml(allocation.allocationId);
      return `<li><button type="button" data-session-choice="${id}" data-focus="session-${id}"
        data-update-key="session-${id}" data-update-value="${sessionChangeKey(row)}"
        aria-controls="charging-session" aria-pressed="${allocation.allocationId === selectedId}">
        <span><strong>${escapeHtml(request.vehicleName ?? request.vehicleId)}</strong><small>${escapeHtml(point.pointId)}</small></span>
        ${badge(request.status, statusTones[request.status])}
      </button></li>`;
    }).join("")}</ul>` : '<p class="charging-empty">No sessions match these filters.</p>'}
  </section>`;
}

function sessionDetails(selected, rows, schedule, now) {
  if (!selected) return "";
  const { point, allocation, request, session } = selected;
  const alternatives = rows.filter(row => row.condition === "Operational" && !row.allocation
    && chargingVehicleType(row.point) === chargingVehicleType(request));
  const end = time(allocation.endTime, now);
  const timing = request.status === "Scheduled"
    ? ["Start by", time(Date.parse(allocation.startTime) + 15 * minute, now)]
    : ["Started", time(session?.startedAt ?? request.startedAt ?? allocation.startTime, now)];
  const overdue = request.status !== "Scheduled" && Date.parse(allocation.endTime) <= Date.parse(now);
  const moveForm = request.status === "Scheduled" && alternatives.length && schedule
    ? `<form class="charging-adjust" data-adjust data-version="${schedule.version}" data-allocation-id="${escapeHtml(allocation.allocationId)}">
        <div>
          ${filterPicker({ name: "point", label: "Move to another point", id: "charging-move", focus: "move", icon: "bolt",
            choices: [["", "Select point"], ...alternatives.map(row => [row.point.pointId, row.point.pointId])], required: true })}
          <button class="button button--secondary" type="submit" data-focus="move-submit">Save move</button>
        </div>
      </form>` : "";

  return `<section class="charging-panel charging-session" aria-labelledby="charging-session-heading" id="charging-session">
    <div class="charging-session-head">
      <p>Selected session</p>
      <div class="charging-session-title"><h2 id="charging-session-heading" data-focus="session-heading" tabindex="-1">${escapeHtml(request.vehicleName ?? request.vehicleId)}</h2>
        ${badge(request.status, statusTones[request.status])}
        ${overdue ? badge("Past planned end", "warning") : ""}</div>
    </div>
    <dl class="charging-session-facts">
      <div><dt>Charging point</dt><dd>${escapeHtml(point.pointId)}</dd></div>
      ${request.parkingReservationId ? `<div><dt>Parking ticket</dt><dd>${escapeHtml(request.parkingReservationId)} · ${escapeHtml(request.parkingStatus ?? "—")}</dd></div>` : ""}
      <div><dt>Charge at request → target</dt><dd>${chargeIndicator(request.currentBatteryPercent)} → ${chargeIndicator(request.targetBatteryPercent)}</dd></div>
      ${Number.isFinite(request.vehicleBatteryPercent) ? `<div><dt>Latest vehicle charge</dt><dd>${chargeIndicator(request.vehicleBatteryPercent)}</dd></div>` : ""}
      <div><dt>${timing[0]} (ICT)</dt><dd>${timing[1]}</dd></div>
      <div><dt>Planned end (ICT)</dt><dd>${end}</dd></div>
      ${Number.isFinite(request.estimatedDurationMinutes) ? `<div><dt>Estimated duration</dt><dd>${request.estimatedDurationMinutes} min</dd></div>` : ""}
    </dl>
    <div class="charging-actions">${sessionActions(selected)}</div>
    ${moveForm}
  </section>`;
}

function waitlist(waiting, now) {
  return `<section class="charging-panel" aria-labelledby="charging-waitlist-heading">
    <div class="charging-panel-head">
      <div><h2 id="charging-waitlist-heading">FCFS waitlist</h2><p>By submission time. Ties go to the lower charge.</p></div>
      <span class="charging-count">${waiting.length} waiting</span>
    </div>
    ${waiting.length ? `<table class="charging-queue">
      <thead><tr><th scope="col">Queue</th><th scope="col">Vehicle / request</th><th scope="col">Request → target charge</th><th scope="col">Submitted</th><th scope="col">Requested window</th><th scope="col">Reason</th></tr></thead>
      <tbody>${waiting.map(request => `<tr data-update-key="queue-${escapeHtml(request.requestId)}"
        data-update-value="${escapeHtml(`${request.queuePosition}|${chargingWaitReason(request)}`)}">
        <td data-label="Queue">#${request.queuePosition}</td>
        <td data-label="Vehicle"><strong>${escapeHtml(request.vehicleName ?? request.vehicleId)}</strong><small title="${escapeHtml(request.requestId)}">${chargingVehicleType(request) === "CAR" ? "Car" : "Motorcycle"} · ${escapeHtml(request.requestId)}</small></td>
        <td data-label="Charge">${chargeIndicator(request.currentBatteryPercent)} → ${chargeIndicator(request.targetBatteryPercent)}</td>
        <td data-label="Submitted">${time(request.submittedAt, now)}</td>
        <td data-label="Requested">${time(request.requestedStart, now)} – ${time(request.requestedEnd, now)}</td>
        <td data-label="Reason">${badge(chargingWaitReason(request), chargingWaitReason(request) === "Future start" ? "info" : "warning")}</td>
      </tr>`).join("")}</tbody>
    </table>` : '<p class="charging-empty">No vehicles are waiting for a charging point at this Hub.</p>'}
  </section>`;
}

export function mount(root, { store, api, query }) {
  const initial = store.readSnapshot();
  const view = {
    hubId: initial.hubs.find(hub => hub.id === query?.get("hub"))?.id ?? initial.hubs[0]?.id,
    date: null,
    pointFilter: "all",
    selectedId: initial.chargingAllocations.find(allocation => allocation.requestId === query?.get("request"))?.allocationId ?? null,
    feedback: null
  };
  let selected;
  let previousScope;

  function renderFeedback() {
    const feedback = root.querySelector("[data-charging-feedback]");
    if (!feedback) return;
    feedback.hidden = !view.feedback;
    feedback.textContent = view.feedback?.message ?? "";
    feedback.classList.toggle("is-error", Boolean(view.feedback?.error));
  }

  function render() {
    const focus = root.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    const timelineScroll = root.querySelector(".charging-timeline-scroll");
    const { scrollLeft = 0, scrollTop = 0 } = timelineScroll ?? {};
    const previousTime = Number(timelineScroll?.querySelector(".is-live")?.dataset.time);
    const recentRows = new Map([...root.querySelectorAll("[data-update-key]")]
      .map(row => [row.dataset.updateKey, row.dataset.updateValue]));
    const previousMove = root.querySelector("#charging-move");
    const state = store.readSnapshot();
    const recent = requestActivity(state);
    const activity = activityPanel(recent, state.hubs, state.demoTime);
    const overview = getChargingOverview(store, view.hubId);
    const pointCount = state.chargingPoints.filter(point => point.hubId === view.hubId).length;
    const title = '<header class="charging-heading"><h1>Charging Schedule</h1></header>';
    if (!overview.ok) {
      selected = null;
      previousScope = null;
      const message = overview.code === "CHARGING_DATA_UNAVAILABLE" && !pointCount
        ? "No charging points are configured at this Hub." : overview.message;
      root.innerHTML = `<div class="charging-page">${title}${toolbar(state.hubs, view.hubId, pointCount)}<section class="charging-panel">
        <div class="charging-panel-head"><h2>Point timeline</h2></div>
        <p class="charging-empty" role="status">${escapeHtml(message)}</p>
      </section>${activity}</div>`;
    } else {
      const { waiting, schedule, currentTime } = overview.data;
      const today = dateKey(currentTime);
      const selectedDate = view.date ?? today;
      const live = selectedDate === today;
      const scope = `${view.hubId}|${selectedDate}|${view.pointFilter}`;
      const rows = pointRows(overview.data, state.chargingSessions);
      const visibleRows = rows.filter(row => view.pointFilter === "all" || chargingVehicleType(row.point) === view.pointFilter);
      selected = visibleRows.find(row => row.allocation && row.allocation.allocationId === view.selectedId)
        ?? visibleRows.find(row => row.allocation) ?? null;
      view.selectedId = selected?.allocation.allocationId ?? null;
      root.innerHTML = `<div class="charging-page">${title}
        ${toolbar(state.hubs, view.hubId, pointCount, { rows, date: selectedDate, today, pointFilter: view.pointFilter })}
        <div class="charging-feedback" data-charging-feedback role="status" hidden></div>
        ${metrics(rows, waiting, today, currentTime)}
        ${latestRequest(recent[0], state.hubs)}
        <div class="charging-workspace${live ? " charging-workspace--detail" : ""}">
          ${timeline(rows, currentTime, selectedDate, today, view.selectedId, view.pointFilter)}
          ${live ? `<div class="charging-session-rail">
            ${sessionList(visibleRows, view.selectedId)}
            ${sessionDetails(selected, rows, schedule, currentTime)}
          </div>` : ""}
        </div>
        ${waitlist(waiting, currentTime)}
        ${activity}
      </div>`;
      renderFeedback();
      root.querySelector(".charging-timeline-scroll").scrollTo(scrollLeft, scrollTop);
      if (scope === previousScope) {
        const currentTimeline = root.querySelector(".charging-timeline.is-live");
        if (currentTimeline && previousTime < Date.parse(currentTime)) {
          const { rangeStart, rangeEnd } = currentTimeline.dataset;
          const start = percentInRange(previousTime, Number(rangeStart), Number(rangeEnd));
          playMotion(currentTimeline, [{ "--now": `${start}%` }, { "--now": currentTimeline.style.getPropertyValue("--now") }], 460);
        }
        for (const row of root.querySelectorAll("[data-update-key]")) {
          if (recentRows.get(row.dataset.updateKey) !== row.dataset.updateValue) {
            playMotion(row, [{ opacity: .55 }, { opacity: 1 }], 240);
          }
        }
      }
      previousScope = scope;
      const nextMove = root.querySelector("#charging-move");
      if (previousMove && nextMove && previousMove.form.dataset.allocationId === nextMove.form.dataset.allocationId
        && [...nextMove.options].some(option => option.value === previousMove.value)) {
        nextMove.value = previousMove.value;
        syncFilterPicker(nextMove);
      }
    }
    if (focus) {
      const replacement = [...root.querySelectorAll("[data-focus]")].find(element => element.dataset.focus === focus);
      (replacement ?? root.querySelector("#charging-session-heading") ?? root.querySelector("#charging-hub-trigger"))?.focus({ preventScroll: true });
    }
  }

  function onChange(event) {
    if (event.target.id === "charging-date") {
      const { value, max } = event.target;
      if (value && event.target.validity.valid) view.date = value === max ? null : value;
      render();
      return;
    }
    if (event.target.id !== "charging-hub") return;
    view.hubId = event.target.value;
    view.selectedId = null;
    view.feedback = null;
    render();
  }

  async function onClick(event) {
    if (event.target.closest("[data-open-activity]")) {
      root.querySelector("#charging-activity-heading")?.focus();
      root.querySelector("#charging-activity")?.scrollIntoView({ block: "start" });
      return;
    }
    const filter = event.target.closest("[data-point-filter]");
    if (filter) {
      if (filter.dataset.pointFilter === view.pointFilter) return;
      view.pointFilter = filter.dataset.pointFilter;
      root.querySelector(".charging-timeline-scroll").scrollTop = 0;
      render();
      return;
    }
    if (event.target.closest("[data-today]")) {
      view.date = null;
      render();
      root.querySelector("#charging-date")?.focus();
      return;
    }
    const bar = event.target.closest("[data-allocation]");
    const choiceButton = event.target.closest("[data-session-choice]");
    if (bar || choiceButton) {
      const id = bar?.dataset.allocation ?? choiceButton.dataset.sessionChoice;
      const changed = view.selectedId !== id;
      view.selectedId = id;
      view.feedback = null;
      render();
      if (changed) revealPanel(root.querySelector("#charging-session"));
      if (choiceButton) {
        const scroll = root.querySelector(".charging-timeline-scroll");
        const selectedBar = scroll.querySelector('.charging-bar[aria-pressed="true"]');
        if (selectedBar) {
          const offset = selectedBar.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
          const headerHeight = scroll.querySelector(".charging-axis").offsetHeight;
          if (offset < headerHeight || offset + selectedBar.offsetHeight > scroll.clientHeight) {
            scroll.scrollTop += offset - headerHeight - 12;
          }
        }
        return;
      }
      const heading = root.querySelector("#charging-session-heading");
      heading?.focus({ preventScroll: true });
      root.querySelector("#charging-session")?.scrollIntoView({ block: "nearest" });
      return;
    }
    const button = event.target.closest("[data-event]");
    if (!button || !selected) return;

    const { request, allocation } = selected;
    const { event: kind, choice } = button.dataset;
    button.disabled = true;
    const result = await chargingCommand(api, store, "charging.event", {
      eventId: crypto.randomUUID(),
      kind,
      requestId: request.requestId,
      vehicleId: request.vehicleId,
      pointId: allocation.pointId,
      observedAt: store.readSnapshot().demoTime,
      ...(request.activeSessionId ? { sessionId: request.activeSessionId } : {}),
      ...(choice ? { stopChoice: choice } : {}),
      ...(kind === "TARGET_REACHED" ? { batteryPercent: request.targetBatteryPercent } : {})
    });
    const needsReview = result.ok && result.data?.status === "RECONCILIATION_REQUIRED";
    view.feedback = {
      error: !result.ok || needsReview,
      message: !result.ok ? result.message : needsReview ? result.data.message
        : `${request.vehicleId} · ${result.data.status}`
    };
    button.disabled = false;
    renderFeedback();
  }

  async function onSubmit(event) {
    const form = event.target.closest("[data-adjust]");
    if (!form || !selected) return;
    event.preventDefault();
    const pointId = new FormData(form).get("point");
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    const result = await chargingCommand(api, store, "charging.adjust", {
      allocationId: selected.allocation.allocationId, pointId, expectedVersion: Number(form.dataset.version)
    });
    view.feedback = { error: !result.ok, message: result.ok ? `Allocation moved to ${pointId}.` : result.message };
    submit.disabled = false;
    renderFeedback();
  }

  render();
  const unsubscribe = store.subscribe(render);
  root.addEventListener("change", onChange);
  root.addEventListener("click", onClick);
  root.addEventListener("submit", onSubmit);
  return () => {
    unsubscribe();
    root.removeEventListener("change", onChange);
    root.removeEventListener("click", onClick);
    root.removeEventListener("submit", onSubmit);
  };
}
