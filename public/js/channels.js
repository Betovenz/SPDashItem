const listEl = document.getElementById("channel-list");
const emptyEl = document.getElementById("empty");
const addBtn = document.getElementById("add-btn");
const addMsg = document.getElementById("add-msg");
const labelInput = document.getElementById("label-input");
const cookieInput = document.getElementById("cookie-input");

function initials(name) {
  if (!name) return "?";
  return name.trim().slice(0, 2).toUpperCase();
}

function statusChip(status) {
  if (status === "ok") return `<span class="chip c-ok"><span class="dot"></span>ใช้งานได้</span>`;
  return `<span class="chip c-error"><span class="dot"></span>Cookie หมดอายุ</span>`;
}

function fmtDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleDateString("th-TH", { year: "numeric", month: "short", day: "numeric" });
}

async function loadChannels() {
  const res = await fetch("/api/channels");
  const channels = await res.json();
  Logbox.log("GET /api/channels", channels);
  render(channels);
}

// cookies never leave the server, but redact defensively before anything goes into
// the on-page debug log too — this panel is meant to be screenshotted for troubleshooting
function redactCookie(cookie) {
  return cookie.length > 24 ? `${cookie.slice(0, 24)}…(redacted, ${cookie.length} chars)` : "(redacted)";
}

function render(channels) {
  if (channels.length === 0) {
    listEl.innerHTML = "";
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";
  listEl.innerHTML = channels
    .map(
      (c) => `
    <div class="card channel-row" data-id="${c.id}">
      <div class="avatar">${initials(c.name || c.label)}</div>
      <div class="info">
        <div class="name">${c.label || c.name || "ไม่มีชื่อ"}</div>
        <div class="meta">
          <span>${c.name ? `@${c.name}` : ""}</span>
          <span class="mono">affiliate_id: ${c.affiliate_id || "-"}</span>
          <span>เพิ่มเมื่อ ${fmtDate(c.added_at)}</span>
        </div>
      </div>
      <div class="status">${statusChip(c.status)}</div>
      <div class="actions">
        <button class="icon-btn" title="รีเฟรชสถานะ" data-action="refresh" data-id="${c.id}">&#8635;</button>
        <button class="icon-btn danger" title="ลบช่องทาง" data-action="remove" data-id="${c.id}">&times;</button>
      </div>
    </div>`
    )
    .join("");
}

listEl.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;

  if (action === "remove") {
    if (!confirm("ลบช่องทางนี้และ cookie ที่เก็บไว้ถาวรหรือไม่?")) return;
    const res = await fetch(`/api/channels/${id}`, { method: "DELETE" });
    Logbox.log(`DELETE /api/channels/${id}`, await res.json());
    loadChannels();
  } else if (action === "refresh") {
    btn.disabled = true;
    const res = await fetch(`/api/channels/${id}/refresh`, { method: "POST" });
    Logbox.log(`POST /api/channels/${id}/refresh`, await res.json());
    loadChannels();
  }
});

addBtn.addEventListener("click", async () => {
  const cookie = cookieInput.value.trim();
  const label = labelInput.value.trim();
  addMsg.textContent = "";
  addMsg.className = "msg";

  if (!cookie) {
    addMsg.textContent = "กรุณาวางค่า cookie ก่อน";
    addMsg.classList.add("err");
    return;
  }

  addBtn.disabled = true;
  addBtn.textContent = "กำลังตรวจสอบ...";
  try {
    Logbox.log("POST /api/channels (request)", { label, cookie: redactCookie(cookie) });
    const res = await fetch("/api/channels", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cookie, label }),
    });
    const data = await res.json();
    Logbox.log("POST /api/channels (response)", data);
    if (!res.ok) throw new Error(data.error || "เพิ่มช่องทางไม่สำเร็จ");
    addMsg.textContent = `เพิ่มสำเร็จ: ${data.name} (${data.affiliate_id})`;
    addMsg.classList.add("ok");
    cookieInput.value = "";
    labelInput.value = "";
    loadChannels();
  } catch (err) {
    addMsg.textContent = err.message;
    addMsg.classList.add("err");
  } finally {
    addBtn.disabled = false;
    addBtn.textContent = "เพิ่มช่องทาง";
  }
});

loadChannels();
