const channelSelect = document.getElementById("channel-select");
const dateFrom = document.getElementById("date-from");
const dateTo = document.getElementById("date-to");
const reloadBtn = document.getElementById("reload-btn");
const statusNote = document.getElementById("status-note");
const contentEl = document.getElementById("content");
const emptyEl = document.getElementById("empty");

const fmt = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
const fmtBaht = (n) => "฿" + fmt(n);

function initials(name) {
  if (!name) return "?";
  return name.trim().slice(0, 2).toUpperCase();
}

function thumbHtml(item, size) {
  const ph = `<span class="ph">${initials(item.item_name)}</span>`;
  const img = item.image_url
    ? `<img src="${item.image_url}" alt="" loading="lazy" onerror="this.remove()">`
    : "";
  return `<span class="thumb-wrap ${size}">${img}${ph}</span>`;
}

function bucketOf(label) {
  if (label === "ShopeeVDO") return "shopeevdo";
  if (label === "ShopeeLive") return "shopeelive";
  return "social";
}

function sourceChipsHtml(sources) {
  if (!sources) return "";
  return Object.entries(sources)
    .sort((a, b) => b[1].commission_thb - a[1].commission_thb)
    .map(([label]) => `<span class="source-tag ${bucketOf(label)}">${label}</span>`)
    .join("");
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

const selected = new Set();

const STATUS_LABEL = {
  Pending: { label: "รอตรวจสอบ (Pending)", cls: "c-pending" },
  "Waiting for payment": { label: "รอชำระเงิน", cls: "c-waiting" },
  Invalid: { label: "ไม่ผ่านเงื่อนไข (Invalid)", cls: "c-invalid" },
};

// Date-range presets, computed against the Bangkok calendar day (UTC+7) regardless
// of the browser's own timezone, so "today" always matches what Shopee itself shows.
function bangkokToday() {
  const shifted = new Date(Date.now() + 7 * 3600 * 1000);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth(), d: shifted.getUTCDate() };
}
function ymd(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
function addDaysUTC({ y, m, d }, delta) {
  return new Date(Date.UTC(y, m, d + delta));
}
// Mirrors the exact preset ranges used by affiliate.shopee.co.th's own conversion
// report page (verified against its report/list?purchase_time_s=...&purchase_time_e=...
// calls): each preset ends "today" and reaches back N-1 days, so "7 days" is 7
// calendar days inclusive, not 7 days before today.
function presetRange(preset) {
  const t = bangkokToday();
  const today = new Date(Date.UTC(t.y, t.m, t.d));
  switch (preset) {
    case "today":
      return { from: ymd(today), to: ymd(today) };
    case "7d":
      return { from: ymd(addDaysUTC(t, -6)), to: ymd(today) };
    case "15d":
      return { from: ymd(addDaysUTC(t, -14)), to: ymd(today) };
    case "30d":
      return { from: ymd(addDaysUTC(t, -29)), to: ymd(today) };
    default:
      return { from: ymd(addDaysUTC(t, -29)), to: ymd(today) };
  }
}

let DATA = [];
let sortKey = "commission_thb";
let sortDir = -1;
let query = "";
let currentByQty = [];
let currentByComm = [];
let currentPage = 1;
const PAGE_SIZE = 100;
const sourceFilter = new Set(); // empty = no filter, show everything

function getFilteredSortedRows() {
  const rows = DATA.filter((r) => {
    const matchesQuery = (r.item_name + r.shop_name).toLowerCase().includes(query.toLowerCase());
    const matchesSource = sourceFilter.size === 0 || (r.source_buckets || []).some((b) => sourceFilter.has(b));
    return matchesQuery && matchesSource;
  });
  rows.sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : a[sortKey] < b[sortKey] ? -1 : 0) * sortDir);
  return rows;
}

function getCurrentPage() {
  const rows = getFilteredSortedRows();
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  currentPage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  return { rows, pageRows: rows.slice(start, start + PAGE_SIZE), totalPages, start };
}

// checkboxes live in the table AND both Top-10 panels; keep all three in sync
// on every toggle rather than tracking which one fired.
function onSelectionChanged() {
  renderTable();
  renderChart(document.getElementById("chart-qty"), currentByQty, "qty", (v) => v + " ชิ้น");
  renderChart(document.getElementById("chart-commission"), currentByComm, "commission_thb", (v) => fmtBaht(v));
}

async function loadChannelOptions() {
  const res = await fetch("/api/channels");
  const channels = await res.json();
  Logbox.log("GET /api/channels", channels);
  if (channels.length === 0) {
    emptyEl.style.display = "block";
    contentEl.style.display = "none";
    return false;
  }
  emptyEl.style.display = "none";
  channelSelect.innerHTML =
    `<option value="all">ทุกช่องทาง (${channels.length})</option>` +
    channels.map((c) => `<option value="${c.id}">${c.label || c.name}</option>`).join("");
  return true;
}

async function loadSummary() {
  const params = new URLSearchParams({
    channel_id: channelSelect.value,
    from: dateFrom.value,
    to: dateTo.value,
  });
  statusNote.textContent = "กำลังโหลด...";
  reloadBtn.disabled = true;
  try {
    const res = await fetch(`/api/dashboard/summary?${params}`);
    const data = await res.json();
    Logbox.log(`GET /api/dashboard/summary?${params}`, data);
    if (!res.ok) throw new Error(data.error || "โหลดข้อมูลไม่สำเร็จ");
    render(data);
    statusNote.textContent = `อัปเดตล่าสุด ${new Date().toLocaleTimeString("th-TH")}`;
  } catch (err) {
    statusNote.textContent = err.message;
  } finally {
    reloadBtn.disabled = false;
  }
}

function render(data) {
  contentEl.style.display = "flex";
  DATA = data.items;
  selected.clear();
  currentPage = 1;

  const t = data.totals;
  document.getElementById("stat-commission").textContent = fmtBaht(t.commission_thb);
  document.getElementById("stat-commission-foot").textContent = `จาก ${t.unique_items} รายการสินค้า`;
  document.getElementById("stat-revenue").textContent = fmtBaht(t.revenue_thb);
  document.getElementById("stat-revenue-foot").textContent = `อัตราคอมเฉลี่ย ${t.revenue_thb ? ((t.commission_thb / t.revenue_thb) * 100).toFixed(1) : 0}%`;
  document.getElementById("stat-qty").textContent = fmt(t.qty);
  document.getElementById("stat-qty-foot").textContent = `${t.order_count} ออเดอร์ / ${t.unique_shops} ร้านค้า`;
  document.getElementById("stat-channels").textContent = data.channels_used.length;
  document.getElementById("stat-channels-foot").textContent = data.channels_used.map((c) => c.label || c.name).join(", ") || "-";

  const chipsHtml = Object.entries(data.status_counts)
    .map(([status, count]) => {
      const meta = STATUS_LABEL[status] || { label: status, cls: "c-pending" };
      return `<span class="chip ${meta.cls}"><span class="dot"></span>${meta.label} &middot; ${count}</span>`;
    })
    .join(" ");
  document.getElementById("status-chips").innerHTML = chipsHtml || '<span class="count-note">ไม่มีคำสั่งซื้อในช่วงนี้</span>';

  if (DATA.length === 0) {
    currentByQty = [];
    currentByComm = [];
    document.getElementById("pick-qty").innerHTML = '<div class="empty-state">ไม่มีข้อมูลสินค้าในช่วงเวลานี้</div>';
    document.getElementById("pick-commission").innerHTML = "";
    document.getElementById("chart-qty").innerHTML = "";
    document.getElementById("chart-commission").innerHTML = "";
    renderTable();
    return;
  }

  currentByQty = [...DATA].sort((a, b) => b.qty - a.qty);
  currentByComm = [...DATA].sort((a, b) => b.commission_thb - a.commission_thb);

  renderPick(document.getElementById("pick-qty"), currentByQty[0], "ขายดีที่สุด", "จำนวนที่ขายได้", currentByQty[0].qty + " ชิ้น",
    "ขายได้มากสุดในช่วงนี้ — สัญญาณว่าคนสนใจ/ตัดสินใจซื้อง่าย เหมาะทำคลิปดึงยอดวิวกว้างๆ");
  renderPick(document.getElementById("pick-commission"), currentByComm[0], "ทำค่าคอมสูงสุด", "ค่าคอมรวม", fmtBaht(currentByComm[0].commission_thb),
    `อัตราคอมเฉลี่ย ${currentByComm[0].rate}% ต่อออเดอร์ — เหมาะทำคลิปรีวิวเจาะลึกที่ปิดการขายได้`);

  renderChart(document.getElementById("chart-qty"), currentByQty, "qty", (v) => v + " ชิ้น");
  renderChart(document.getElementById("chart-commission"), currentByComm, "commission_thb", (v) => fmtBaht(v));

  renderTable();
}

function renderPick(el, item, tag, metricLabel, metricValue, why) {
  el.innerHTML = `
    <span class="tag">${tag}</span>
    <div class="head-row">
      ${thumbHtml(item, "lg")}
      <div>
        <div class="name">${item.item_name}</div>
        <div class="shop-row"><span class="shop">${item.shop_name}</span>${sourceChipsHtml(item.sources)}</div>
      </div>
    </div>
    <div class="metrics">
      <div class="m"><div class="k">${metricLabel}</div><div class="v mono">${metricValue}</div></div>
      <div class="m"><div class="k">ยอดขาย</div><div class="v mono" style="font-size:15px;color:var(--text-secondary);font-weight:500;">${fmtBaht(item.revenue_thb)}</div></div>
      <div class="m"><div class="k">ค่าคอม</div><div class="v mono" style="font-size:15px;color:var(--text-secondary);font-weight:500;">${fmtBaht(item.commission_thb)}</div></div>
    </div>
    <div class="why">${why}</div>
    <div class="pick-actions">
      <button class="btn btn-ghost copy-link" data-copy-link="${item.product_url}">คัดลอกลิงก์สินค้า</button>
      <button class="btn btn-ghost" data-action="view-orders" data-id="${item.item_id}">ดูจำนวนการสั่งซื้อ</button>
    </div>
  `;
}

function renderChart(el, list, key, formatter) {
  const top = list.slice(0, 10);
  if (top.length === 0) { el.innerHTML = ""; } else {
    const max = top[0][key] || 1;
    el.innerHTML = top
      .map(
        (r, i) => `
      <div class="bar-row ${i === 0 ? "rank1" : ""}">
        <input type="checkbox" class="row-check" data-id="${r.item_id}" ${selected.has(r.item_id) ? "checked" : ""}>
        <div class="rk">${i + 1}</div>
        ${thumbHtml(r, "xs")}
        <div class="mid">
          <div class="lbl" title="${r.item_name.replace(/"/g, "&quot;")}">${r.item_name}</div>
          <div class="track"><div class="fill" style="width:${Math.max(4, (r[key] / max) * 100)}%"></div></div>
        </div>
        <div class="val mono">${formatter(r[key])}</div>
        <button class="copy-icon-btn" title="คัดลอกลิงก์สินค้า" data-copy-link="${r.product_url}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
        </button>
      </div>`
      )
      .join("");
  }
  updatePanelControls(el.id, top);
}

// syncs a Top-10 panel's own "select all" checkbox + "copy selected" button
// against the shared `selected` set, scoped to just that panel's 10 items.
function updatePanelControls(idPrefix, top) {
  const selAll = document.getElementById(`${idPrefix}-selectall`);
  const copyBtn = document.getElementById(`${idPrefix}-copy-btn`);
  const copyCount = document.getElementById(`${idPrefix}-copy-count`);
  if (!selAll || !copyBtn || !copyCount) return;
  const selectedInPanel = top.filter((r) => selected.has(r.item_id));
  selAll.checked = top.length > 0 && selectedInPanel.length === top.length;
  copyCount.textContent = selectedInPanel.length;
  copyBtn.classList.toggle("show", selectedInPanel.length > 0);
}

function wirePanelControls(idPrefix, getList) {
  document.getElementById(`${idPrefix}-selectall`).addEventListener("change", (e) => {
    getList()
      .slice(0, 10)
      .forEach((r) => (e.target.checked ? selected.add(r.item_id) : selected.delete(r.item_id)));
    onSelectionChanged();
  });
  document.getElementById(`${idPrefix}-copy-btn`).addEventListener("click", async () => {
    const links = getList()
      .slice(0, 10)
      .filter((r) => selected.has(r.item_id))
      .map((r) => r.product_url);
    if (links.length === 0) return;
    await copyText(links.join("\n"));
    showToast(`คัดลอกลิงก์ ${links.length} รายการแล้ว`);
  });
}

function renderTable() {
  const { rows, pageRows, totalPages, start } = getCurrentPage();
  document.getElementById("tbody").innerHTML = pageRows
    .map(
      (r) => `
    <tr class="${selected.has(r.item_id) ? "selected" : ""}">
      <td class="chk-col"><input type="checkbox" class="row-check" data-id="${r.item_id}" ${selected.has(r.item_id) ? "checked" : ""}></td>
      <td class="name-cell">
        ${thumbHtml(r, "sm")}
        <div class="txt"><div class="nm">${r.item_name}</div><div class="sh-row"><span class="sh">${r.shop_name}</span>${sourceChipsHtml(r.sources)}<button class="view-orders-chip" data-action="view-orders" data-id="${r.item_id}">กดดูรายการสั่งซื้อ</button></div></div>
      </td>
      <td class="num mono">${fmt(r.qty)}</td>
      <td class="num mono">${r.order_lines}</td>
      <td class="num mono">${fmtBaht(r.revenue_thb)}</td>
      <td class="num mono">${fmtBaht(r.commission_thb)}</td>
      <td class="num"><span class="rate-pill">${r.rate}%</span></td>
      <td class="link-col">
        <button class="copy-icon-btn" title="คัดลอกลิงก์สินค้า" data-copy-link="${r.product_url}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
        </button>
      </td>
    </tr>`
    )
    .join("");
  document.getElementById("count-note").textContent =
    rows.length > 0 ? `${start + 1}–${start + pageRows.length} จาก ${rows.length} รายการ` : "0 รายการ";
  renderPagination(totalPages);
  updateBulkCopyButton();
  syncSelectAll(pageRows);
}

function renderPagination(totalPages) {
  const el = document.getElementById("pagination");
  if (totalPages <= 1) { el.innerHTML = ""; return; }

  const pages = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2) pages.push(p);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }

  el.innerHTML =
    `<button class="page-btn" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""}>&#8249;</button>` +
    pages
      .map((p) =>
        p === "…"
          ? `<span class="page-ellipsis">…</span>`
          : `<button class="page-btn ${p === currentPage ? "active" : ""}" data-page="${p}">${p}</button>`
      )
      .join("") +
    `<button class="page-btn" data-page="${currentPage + 1}" ${currentPage === totalPages ? "disabled" : ""}>&#8250;</button>`;
}

document.getElementById("pagination").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-page]");
  if (!btn || btn.disabled) return;
  currentPage = Number(btn.dataset.page);
  renderTable();
});

function updateBulkCopyButton() {
  const btn = document.getElementById("bulk-copy-btn");
  document.getElementById("bulk-copy-count").textContent = selected.size;
  btn.classList.toggle("show", selected.size > 0);
}

function syncSelectAll(visibleRows) {
  const selectAll = document.getElementById("select-all");
  const visibleIds = visibleRows.map((r) => r.item_id);
  selectAll.checked = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
}

document.querySelectorAll("thead th[data-key]").forEach((th) => {
  th.addEventListener("click", () => {
    const key = th.dataset.key;
    if (sortKey === key) sortDir *= -1;
    else { sortKey = key; sortDir = key === "item_name" ? 1 : -1; }
    document.querySelectorAll("thead th[data-key]").forEach((t) => t.classList.remove("sorted"));
    th.classList.add("sorted");
    th.querySelector(".arrow").innerHTML = sortDir === 1 ? "&#9652;" : "&#9662;";
    currentPage = 1;
    renderTable();
  });
});

document.getElementById("search").addEventListener("input", (e) => { query = e.target.value; currentPage = 1; renderTable(); });

document.querySelectorAll(".source-filter-cb").forEach((cb) => {
  cb.addEventListener("change", (e) => {
    if (e.target.checked) sourceFilter.add(e.target.value);
    else sourceFilter.delete(e.target.value);
    currentPage = 1;
    renderTable();
  });
});
reloadBtn.addEventListener("click", loadSummary);

function setActivePreset(preset) {
  document.querySelectorAll(".preset-btn").forEach((b) => b.classList.toggle("active", b.dataset.preset === preset));
}

document.querySelectorAll(".preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const range = presetRange(btn.dataset.preset);
    dateFrom.value = range.from;
    dateTo.value = range.to;
    setActivePreset(btn.dataset.preset);
    loadSummary();
  });
});

// manually editing either date clears the preset highlight (range no longer matches a canned one)
[dateFrom, dateTo].forEach((input) => input.addEventListener("change", () => setActivePreset(null)));

// row checkboxes live in the table AND both Top-10 panels (event delegation, since
// all three are re-rendered often); any toggle anywhere re-syncs all three via onSelectionChanged.
document.getElementById("tbody").addEventListener("change", (e) => {
  const cb = e.target.closest("input.row-check");
  if (!cb) return;
  const id = Number(cb.dataset.id);
  if (cb.checked) selected.add(id);
  else selected.delete(id);
  onSelectionChanged();
});

document.getElementById("select-all").addEventListener("change", (e) => {
  const { pageRows } = getCurrentPage();
  pageRows.forEach((r) => (e.target.checked ? selected.add(r.item_id) : selected.delete(r.item_id)));
  onSelectionChanged();
});

["chart-qty", "chart-commission"].forEach((id) => {
  document.getElementById(id).addEventListener("change", (e) => {
    const cb = e.target.closest("input.row-check");
    if (!cb) return;
    const itemId = Number(cb.dataset.id);
    if (cb.checked) selected.add(itemId);
    else selected.delete(itemId);
    onSelectionChanged();
  });
});

wirePanelControls("chart-qty", () => currentByQty);
wirePanelControls("chart-commission", () => currentByComm);

document.getElementById("bulk-copy-btn").addEventListener("click", async () => {
  const links = DATA.filter((r) => selected.has(r.item_id)).map((r) => r.product_url);
  if (links.length === 0) return;
  await copyText(links.join("\n"));
  showToast(`คัดลอกลิงก์ ${links.length} รายการแล้ว`);
});

// delegated click for any "copy this product's link" control (table icon buttons + spotlight buttons)
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy-link]");
  if (!btn) return;
  await copyText(btn.dataset.copyLink);
  if (btn.classList.contains("copy-icon-btn")) {
    btn.classList.add("copied");
    setTimeout(() => btn.classList.remove("copied"), 1200);
  }
  showToast("คัดลอกลิงก์สินค้าแล้ว");
});

function openOrdersModalForItem(itemId) {
  const item = DATA.find((r) => r.item_id === itemId);
  if (!item) return;
  const rows = [...(item.orders || [])].sort((a, b) => b.qty - a.qty);
  document.getElementById("orders-modal-title").textContent = item.item_name;
  document.getElementById("orders-modal-sub").textContent = `${rows.length} ออเดอร์ — เรียงจากจำนวนชิ้นมากไปน้อย`;
  document.getElementById("orders-tbody").innerHTML = rows
    .map(
      (o) => `
    <tr>
      <td class="mono">${o.order_sn}</td>
      <td class="num mono">${fmt(o.qty)}</td>
      <td class="num mono">${fmtBaht(o.commission_thb)}</td>
    </tr>`
    )
    .join("");
  document.getElementById("orders-modal").classList.add("show");
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest('[data-action="view-orders"]');
  if (!btn) return;
  openOrdersModalForItem(Number(btn.dataset.id));
});
document.getElementById("orders-modal-close").addEventListener("click", () => {
  document.getElementById("orders-modal").classList.remove("show");
});
document.getElementById("orders-modal").addEventListener("click", (e) => {
  if (e.target.id === "orders-modal") e.currentTarget.classList.remove("show");
});

(async function init() {
  const { from, to } = presetRange("30d");
  dateFrom.value = from;
  dateTo.value = to;
  setActivePreset("30d");
  const hasChannels = await loadChannelOptions();
  if (hasChannels) loadSummary();
})();
