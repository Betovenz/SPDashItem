// Shared collapsible debug-log panel. Rendered by dashboard.html and channels.html
// into a fixed #debug-logs / #debug-logs-body pair; each page just calls Logbox.log(...)
// wherever it fetches something worth inspecting.
//
// Only ever shown on localhost — these logs echo full API responses (sales data,
// account names), so on any other hostname (e.g. once this is deployed) the panel
// stays hidden and entries aren't even collected.
const Logbox = (() => {
  const ENABLED = ["localhost", "127.0.0.1"].includes(location.hostname);
  const MAX_ENTRIES = 50;
  const entries = [];

  if (!ENABLED) {
    document.addEventListener("DOMContentLoaded", () => {
      const el = document.getElementById("debug-logs");
      if (el) el.style.display = "none";
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  }

  function render() {
    if (!ENABLED) return;
    const body = document.getElementById("debug-logs-body");
    const count = document.getElementById("debug-logs-count");
    if (!body || !count) return;
    count.textContent = entries.length;
    body.innerHTML = entries
      .slice()
      .reverse()
      .map(
        (e, i) => `
      <details class="log-entry">
        <summary><span class="log-time mono">${e.time}</span><span class="log-label">${e.label}</span></summary>
        <pre class="log-json mono">${escapeHtml(JSON.stringify(e.data, null, 2))}</pre>
      </details>`
      )
      .join("");
  }

  function log(label, data) {
    if (!ENABLED) return;
    entries.push({ time: new Date().toLocaleTimeString("th-TH"), label, data });
    if (entries.length > MAX_ENTRIES) entries.shift();
    render();
  }

  function clear() {
    entries.length = 0;
    render();
  }

  return { log, clear };
})();
