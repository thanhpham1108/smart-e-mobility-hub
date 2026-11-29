import { escapeHtml as e } from "./components.js";

const icons = {
  filter: '<path d="M4 5h16l-6 7v5l-4 2v-7Z"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.2"/>',
  radius: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  ELECTRIC_BICYCLE: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M5.5 17.5 9 10l3.5 7.5h-7m7.5-9H16l2.5 9M8 10h4"/>',
  ELECTRIC_MOTORCYCLE: '<circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M5 18h8.5l3-6H21M19 18l-4-12h-3M3 13h6l2 2h3"/>',
  CAR: '<path d="m5 11 1.6-4.3A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.2L19 11m-14 0h14a2 2 0 0 1 2 2v4H3v-4a2 2 0 0 1 2-2Zm0 6v2m14-2v2M7 14h1m8 0h1"/>'
};

function choiceLabel(label, icon) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</svg>
    <span>${e(label)}</span>`;
}

export function filterPicker({ name, label, choices, value, icon = "filter", id = `filter-${name}`, focus }) {
  const selectedIndex = Math.max(0, choices.findIndex(([key]) => key === value));
  const [, selectedLabel = "No options", selectedIcon = icon] = choices[selectedIndex] ?? [];
  return `<div class="field filter-picker" data-records-input data-filter-icon="${e(icon)}">
    <label for="${e(id)}-trigger" id="${e(id)}-label">${e(label)}</label>
    <select hidden id="${e(id)}" name="${e(name)}">
      ${choices.map(([key, text], index) => `<option value="${e(key)}"${index === selectedIndex ? ' selected' : ''}>${e(text)}</option>`).join("")}
    </select>
    <button type="button" id="${e(id)}-trigger" class="filter-picker__trigger" aria-haspopup="listbox"
      aria-controls="${e(id)}-options" aria-expanded="false" aria-labelledby="${e(id)}-label ${e(id)}-value"
      ${focus ? `data-focus="${e(focus)}"` : ""}${choices.length ? "" : " disabled"}>
      <span class="filter-picker__label" id="${e(id)}-value">${choiceLabel(selectedLabel, selectedIcon)}</span>
    </button>
    <div class="filter-picker__options" id="${e(id)}-options" role="listbox" aria-labelledby="${e(id)}-label" hidden>
      ${choices.map(([, text, optionIcon = icon], index) => `<button type="button" role="option" tabindex="-1" aria-selected="${index === selectedIndex}">
        <span class="filter-picker__label">${choiceLabel(text, optionIcon)}</span>
      </button>`).join("")}
    </div>
  </div>`;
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
    const width = Math.min(Math.max(bounds.width, minWidth), viewport - 24);
    const left = Math.max(12, Math.min(bounds.left, viewport - width - 12));
    menu.style.setProperty("--filter-menu-width", `${width}px`);
    menu.style.setProperty("--filter-menu-offset", `${left - bounds.left}px`);
    menu.hidden = false;
    menu.classList.toggle("opens-up", bounds.bottom + 6 + menu.offsetHeight > window.innerHeight
      && bounds.top > menu.offsetHeight + 6);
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
    const index = [...option.parentElement.children].indexOf(option);
    if (select.selectedIndex === index) {
      close(true);
      return;
    }
    picker.querySelector('[aria-selected="true"]').setAttribute("aria-selected", "false");
    option.setAttribute("aria-selected", "true");
    select.selectedIndex = index;
    picker.querySelector(".filter-picker__trigger .filter-picker__label").innerHTML = option.firstElementChild.innerHTML;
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
  window.addEventListener("resize", () => close());
}
