export function studentShell(path) {
  const nav = [
    ["/student/hubs", "Hubs"], ["/student/rental", "Rentals"], ["/student/parking", "Parking & Charging"], ["/student/profile", "Profile"]
  ].map(([href, label]) => `<a href="#${href}" ${path === href || path.startsWith(href + "/") ? 'aria-current="page"' : ""}>${label}</a>`).join("");
  return `<div class="student-shell">
    <header class="student-header">
      <a class="student-brand" href="#/student/parking">
        <span class="brand-mark" aria-hidden="true"></span>
        <span class="brand-name"><strong>SmartHub</strong><small>VNU-HCM</small></span>
      </a>
      <nav class="student-nav" aria-label="Student navigation">${nav}</nav>
      <div class="student-tools"><a class="role-switch" href="#/operator/network" aria-label="Switch to Operator portal">Student <span aria-hidden="true">⇄</span></a><span class="avatar" aria-label="Demo student">ST</span></div>
    </header>
    <main class="student-main" id="page-root"></main>
    <footer class="student-footer"><span>VNU-HCM SmartHub · Student Portal</span><div class="demo-controls"><span role="status" data-demo-feedback></span></div></footer>
  </div>`;
}
