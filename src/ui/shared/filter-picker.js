import { escapeHtml as e } from "./components.js";
import { chargeIndicator } from "./charge-indicator.js";

const icons = {
  filter: '<path d="M4 5h16l-6 7v5l-4 2v-7Z"/>',
  bolt: '<path d="m13 2-8 12h6l-1 8 9-12h-6Z"/>',
  status: '<path d="M3 12h4l3-6 4 12 3-6h4"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>',
  parking: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>',
  runs: '<path d="M4 19h16M7 16v-4m5 4V6m5 10V9"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.2"/>',
  radius: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  ELECTRIC_BICYCLE: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9 10l3.5 7.5h-7m7.5-9H16l2.5 9M8 10h4"/>',
  ELECTRIC_MOTORCYCLE: '<circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M5 18h8.5l3-6H21M19 18l-4-12h-3M3 13h6l2 2h3"/>',
  CAR: '<path d="m5 11 1.6-4.3A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.2L19 11m-14 0h14a2 2 0 0 1 2 2v4H3v-4a2 2 0 0 1 2-2Zm0 6v2m14-2v2M7 14h1m8 0h1"/>'
};

function choiceLabel(label, icon, details) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[icon] ?? icons.grid}</svg>
    <span class="filter-picker__text">${e(label)}</span>
    ${details ? chargeIndicator(details.charge) : ""}`;
}

export function filterPicker({ name, label, choices, groups = [{ choices }], value, icon = "filter",
  id = `filter-${name}`, focus, required = false, error = "" }) {
  const allChoices = groups.flatMap(group => group.choices);
  const selected = allChoices.find(([key]) => key === value) ?? allChoices[0];
  const [, selectedLabel = "No options", selectedIcon = icon, selectedDetails] = selected ?? [];
  const nativeOption = choice => `<option value="${e(choice[0])}"${choice === selected ? " selected" : ""}>${e(choice[1])}${Number.isFinite(choice[3]?.charge) ? ` · ${e(choice[3].charge)}%` : ""}</option>`;
  const menuOption = choice => `<button type="button" role="option" tabindex="-1" aria-selected="${choice === selected}">
    <span class="filter-picker__label">${choiceLabel(choice[1], choice[2] ?? icon, choice[3])}</span>
  </button>`;
  return `<div class="field filter-picker" data-records-input data-filter-icon="${e(icon)}">
    <label for="${e(id)}-trigger" id="${e(id)}-label">${e(label)}</label>
    <select hidden id="${e(id)}" name="${e(name)}"${required ? " required" : ""}>
      ${groups.map(group => group.label
        ? `<optgroup label="${e(group.label)}">${group.choices.map(nativeOption).join("")}</optgroup>`
        : group.choices.map(nativeOption).join("")).join("")}
    </select>
    <button type="button" id="${e(id)}-trigger" class="filter-picker__trigger" aria-haspopup="listbox"
      aria-controls="${e(id)}-options" aria-expanded="false" aria-labelledby="${e(id)}-label ${e(id)}-value"
      ${focus ? `data-focus="${e(focus)}"` : ""}${allChoices.length ? "" : " disabled"}
      ${required ? `aria-describedby="${e(id)}-error"` : ""}${error ? ' aria-invalid="true"' : ""}>
      <span class="filter-picker__label" id="${e(id)}-value">${choiceLabel(selectedLabel, selectedIcon, selectedDetails)}</span>
    </button>
    <div class="filter-picker__options" id="${e(id)}-options" role="listbox" aria-labelledby="${e(id)}-label"${required ? ' aria-required="true"' : ""} hidden>
      ${groups.map(group => group.label && group.choices.length
        ? `<div role="group" aria-label="${e(group.label)}"><div class="filter-picker__group-label" aria-hidden="true">${e(group.label)}</div>
          ${group.choices.map(menuOption).join("")}</div>`
        : group.choices.map(menuOption).join("")).join("")}
    </div>
    ${required ? `<span class="filter-picker__error" id="${e(id)}-error" aria-live="polite"${error ? "" : " hidden"}>${e(error)}</span>` : ""}
  </div>`;
}

export function syncFilterPicker(select) {
  const picker = select.closest(".filter-picker");
  const options = [...picker.querySelectorAll('[role="option"]')];
  const selected = options[select.selectedIndex];
  options.forEach(option => option.setAttribute("aria-selected", String(option === selected)));
  const trigger = picker.querySelector(".filter-picker__trigger");
  if (selected) trigger.firstElementChild.innerHTML = selected.firstElementChild.innerHTML;
  const error = picker.querySelector(".filter-picker__error");
  if (error && select.validity.valid) {
    error.hidden = true;
    trigger.removeAttribute("aria-invalid");
  }
}

export function mountFilterPickers(root) {
  let expanded = null;

  function close(returnFocus = false) {
    const picker = expanded;
    expanded = null;
    if (!picker) return;
    const trigger = picker.querySelector(".filter-picker__trigger");
    trigger.setAttribute("aria-expanded", "false");
    if (returnFocus) trigger.focus({ preventScroll: true });
    picker.querySelector(".filter-picker__options").hidden = true;
  }

  function open(picker) {
    close();
    expanded = picker;
    picker.querySelector(".filter-picker__trigger").setAttribute("aria-expanded", "true");
    const menu = picker.querySelector(".filter-picker__options");
    const bounds = picker.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth;
    const minWidth = picker.dataset.filterIcon === "pin" ? 340 : 192;
    const width = Math.min(Math.max(bounds.width, minWidth), 480, viewport - 24);
    const left = Math.max(12, Math.min(bounds.left, viewport - width - 12));
    menu.style.setProperty("--filter-menu-width", `${width}px`);
    menu.style.setProperty("--filter-menu-offset", `${left - bounds.left}px`);
    menu.style.removeProperty("--filter-menu-height");
    menu.hidden = false;
    const below = window.innerHeight - bounds.bottom - 18;
    const above = bounds.top - 18;
    const opensUp = below < menu.offsetHeight && above > below;
    menu.classList.toggle("opens-up", opensUp);
    menu.style.setProperty("--filter-menu-height", `${Math.max(84, opensUp ? above : below)}px`);
    const option = menu.querySelector('[aria-selected="true"]');
    if (option) {
      option.focus({ preventScroll: true });
      menu.scrollTop = option.offsetTop - (menu.clientHeight - option.offsetHeight) / 2;
    }
  }

  document.addEventListener("click", event => {
    const picker = event.target.closest(".filter-picker");
    if (!picker || !root.contains(picker)) {
      close();
      return;
    }
    const trigger = event.target.closest(".filter-picker__trigger");
    if (trigger) {
      if (expanded === picker) close(true);
      else open(picker);
      return;
    }
    const option = event.target.closest('[role="option"]');
    if (!option || expanded !== picker) return;
    const select = picker.querySelector("select");
    const index = [...picker.querySelectorAll('[role="option"]')].indexOf(option);
    if (select.selectedIndex === index) {
      close(true);
      return;
    }
    select.selectedIndex = index;
    syncFilterPicker(select);
    const triggerId = picker.querySelector(".filter-picker__trigger").id;
    close(true);
    select.dispatchEvent(new Event("change", { bubbles: true }));
    // Some filters render a new view immediately after selection.
    if (!picker.isConnected && document.activeElement === document.body) {
      document.getElementById(triggerId)?.focus({ preventScroll: true });
    }
  });

  root.addEventListener("keydown", event => {
    const picker = event.target.closest(".filter-picker");
    if (!picker) return;
    const { key } = event;
    if (key === "Escape" && picker === expanded) {
      event.preventDefault();
      close(true);
      return;
    }
    const options = [...picker.querySelectorAll('[role="option"]')];
    const index = options.indexOf(event.target);
    if (index < 0 && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      open(picker);
      return;
    }
    const next = { ArrowDown: Math.min(index + 1, options.length - 1), ArrowUp: Math.max(index - 1, 0), Home: 0, End: options.length - 1 };
    if (index >= 0 && Object.hasOwn(next, key)) {
      event.preventDefault();
      options[next[key]].focus();
    }
  });

  root.addEventListener("focusout", event => {
    if (event.relatedTarget && expanded?.contains(event.target) && !expanded.contains(event.relatedTarget)) close();
  });
  root.addEventListener("invalid", event => {
    const select = event.target;
    if (!select.matches(".filter-picker > select")) return;
    event.preventDefault();
    const picker = select.parentElement;
    const error = picker.querySelector(".filter-picker__error");
    const trigger = picker.querySelector(".filter-picker__trigger");
    error.textContent = select.validationMessage;
    error.hidden = false;
    trigger.setAttribute("aria-invalid", "true");
    trigger.focus();
  }, true);
  window.addEventListener("resize", () => close());
}
