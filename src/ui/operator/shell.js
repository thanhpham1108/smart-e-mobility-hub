export function operatorShell(path, title) {
  const workspace = [["/operator/network", "Network Map"], ["/operator/fleet", "Fleet & Redistribution"], ["/operator/incidents", "Incidents"]];
  const other = [["/operator/charging", "Smart Charging"], ["/operator/what-if", "What-if Simulation"]];
  const links = items => items.map(([href, label]) => `<a class="operator-nav__link" href="#${href}" ${path === href ? 'aria-current="page"' : ""}>${label}</a>`).join("");
  return `<div class="operator-shell">
    <aside class="operator-sidebar" id="operator-navigation" aria-label="Operator navigation">
      <a class="operator-brand" href="#/operator/network">
        <span class="brand-mark" aria-hidden="true"></span>
        <span class="brand-name"><strong>SmartHub Ops</strong><small>VNU-HCM</small></span>
      </a>
      <p class="operator-nav__label">Workspace</p><nav class="operator-nav" aria-label="Workspace">${links(workspace)}</nav>
      <p class="operator-nav__label">Other modules</p><nav class="operator-nav" aria-label="Other modules">${links(other)}</nav>
      <div class="operator-profile"><span class="avatar">OP</span><span><strong>Fleet Operator</strong><small>Operations role</small></span></div>
    </aside>
    <div class="operator-content">
      <header class="operator-topbar">
        <div class="operator-mobile-nav">
          <a class="brand-mark" href="#/operator/network" aria-label="SmartHub Operator home"></a>
          <button type="button" class="menu-button" data-menu-toggle aria-controls="operator-navigation" aria-expanded="false">Menu</button>
        </div>
        <div class="breadcrumb">Smart E-Mobility Hub <span aria-hidden="true">/</span> <strong>${title}</strong></div>
        <div class="operator-topbar__actions"><span class="connection"><i aria-hidden="true"></i> Shared demo</span><a class="role-switch" href="#/student/parking" aria-label="Switch to Student portal">Operator <span aria-hidden="true">⇄</span></a></div>
      </header>
      <div class="operator-demo-bar">
        <span>Demo time <time data-demo-time></time> ICT</span>
        <div class="demo-controls"><span role="status" data-demo-feedback></span><button type="button" class="text-button" data-advance-clock aria-label="Advance demo time by 15 minutes">+15 min</button><button type="button" class="text-button" data-reset-demo>Reset Demo</button></div>
      </div>
      <main class="operator-main" id="page-root"></main>
    </div>
  </div>`;
}
