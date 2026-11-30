import { escapeHtml } from "./components.js";

export function chargeIndicator(percent) {
  if (!Number.isFinite(percent)) {
    return '<span class="charge-indicator" role="img" aria-label="Charge level unavailable">—</span>';
  }
  const level = Math.max(0, Math.min(100, percent));
  const label = escapeHtml(`${level}%`);
  const tone = level <= 20 ? "low" : level <= 40 ? "medium" : "normal";
  return `<span class="charge-indicator" data-charge-tone="${tone}" role="img" aria-label="Charge level ${label}">
    <span class="charge-indicator__icon" style="--charge-fill:${level}%" aria-hidden="true"></span>
    <span aria-hidden="true">${label}</span>
  </span>`;
}
