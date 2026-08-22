import "dotenv/config";
import dns from "node:dns";
import express from "express";
import path from "node:path";
import * as store from "./lib/store.js";

// Node's own DNS resolver fails the SRV lookup mongodb+srv:// needs on some
// networks (seen locally here) even though the OS resolver handles it fine.
// Public resolvers work everywhere, including on Render, so set this unconditionally.
dns.setServers(["8.8.8.8", "1.1.1.1"]);
import { getProfile, getAllConversions, ShopeeApiError } from "./lib/shopeeClient.js";
import { summarize } from "./lib/aggregate.js";

const app = express();
const PORT = process.env.PORT || 4173;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = path.resolve(import.meta.dirname, "..", "public");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(PUBLIC_DIR));

function bangkokRange(from, to) {
  const s = Math.floor(new Date(`${from}T00:00:00+07:00`).getTime() / 1000);
  const e = Math.floor(new Date(`${to}T23:59:59+07:00`).getTime() / 1000);
  return { purchaseTimeS: s, purchaseTimeE: e };
}

function defaultRange() {
  const to = new Date();
  const from = new Date(to.getTime() - 29 * 86400 * 1000);
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

// ---- Channels ----

app.get("/api/channels", async (_req, res) => {
  res.json(await store.listChannels());
});

app.post("/api/channels", async (req, res) => {
  const { cookie, label } = req.body || {};
  if (!cookie || typeof cookie !== "string") {
    return res.status(400).json({ error: "ต้องแนบค่า cookie" });
  }
  try {
    const profile = await getProfile(cookie);
    const channel = await store.addChannel({ label, cookie, profile });
    res.json(channel);
  } catch (err) {
    handleShopeeError(res, err, "เพิ่มช่องทางไม่สำเร็จ ตรวจสอบว่า cookie ยังไม่หมดอายุ");
  }
});

app.post("/api/channels/:id/refresh", async (req, res) => {
  const withCookie = (await store.listChannelsWithCookies()).find((c) => c.id === req.params.id);
  if (!withCookie) return res.status(404).json({ error: "ไม่พบช่องทางนี้" });
  try {
    const profile = await getProfile(withCookie.cookie);
    const updated = await store.updateChannel(req.params.id, {
      name: profile.name,
      affiliate_id: profile.affiliate_id,
      status: "ok",
      last_checked_at: new Date().toISOString(),
    });
    res.json(updated);
  } catch (err) {
    await store.updateChannel(req.params.id, {
      status: "error",
      last_checked_at: new Date().toISOString(),
    });
    handleShopeeError(res, err, "รีเฟรชสถานะไม่สำเร็จ — cookie อาจหมดอายุแล้ว");
  }
});

app.patch("/api/channels/:id", async (req, res) => {
  const { label } = req.body || {};
  if (!label || typeof label !== "string" || !label.trim()) {
    return res.status(400).json({ error: "ชื่อเรียกห้ามว่าง" });
  }
  const updated = await store.updateChannel(req.params.id, { label: label.trim() });
  if (!updated) return res.status(404).json({ error: "ไม่พบช่องทางนี้" });
  res.json(updated);
});

app.delete("/api/channels/:id", async (req, res) => {
  const ok = await store.removeChannel(req.params.id);
  if (!ok) return res.status(404).json({ error: "ไม่พบช่องทางนี้" });
  res.json({ ok: true });
});

// ---- Dashboard ----

app.get("/api/dashboard/summary", async (req, res) => {
  const { from: qFrom, to: qTo, channel_id: channelId = "all" } = req.query;
  const def = defaultRange();
  const from = qFrom || def.from;
  const to = qTo || def.to;
  const { purchaseTimeS, purchaseTimeE } = bangkokRange(from, to);

  const all = await store.listChannelsWithCookies();
  const targets = channelId === "all" ? all : all.filter((c) => c.id === channelId);

  if (targets.length === 0) {
    return res.json({
      range: { from, to },
      channels_used: [],
      totals: { revenue_thb: 0, commission_thb: 0, qty: 0, unique_items: 0, unique_shops: 0, order_count: 0, checkout_count: 0 },
      status_counts: {},
      items: [],
      coverage: { fetched: 0, total: 0 },
    });
  }

  try {
    const perChannel = await Promise.all(
      targets.map((c) => getAllConversions(c.cookie, { purchaseTimeS, purchaseTimeE }))
    );
    const allCheckouts = perChannel.flatMap((r) => r.checkouts);
    const totalReported = perChannel.reduce((s, r) => s + r.totalCount, 0);
    const summary = summarize(allCheckouts);

    res.json({
      range: { from, to },
      channels_used: targets.map((c) => ({ id: c.id, label: c.label, name: c.name })),
      ...summary,
      coverage: { fetched: allCheckouts.length, total: totalReported },
    });
  } catch (err) {
    handleShopeeError(res, err, "ดึงรายงานไม่สำเร็จ");
  }
});

function handleShopeeError(res, err, fallbackMsg) {
  if (err instanceof ShopeeApiError) {
    return res.status(502).json({ error: `${fallbackMsg}: ${err.message}` });
  }
  console.error(err);
  res.status(500).json({ error: fallbackMsg });
}

app.listen(PORT, HOST, () => {
  console.log(`DBShopee01 running at http://${HOST}:${PORT}`);
});
