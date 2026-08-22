const MONEY_SCALE = 100000;

// Shopee only fills in internal_source for traffic from its own app surfaces
// (Shopee Video, Shopee Live). Traffic that arrived via an outside link — Line,
// Facebook, etc. — leaves internal_source blank and puts the real source in
// direct_source / last_external_source instead. Check in priority order (most
// specific/reliable first) and take the first non-empty one; duplicates across
// fields (as in the Line example) collapse to that single value naturally since
// we only ever return one.
export function sourceLabel(checkout) {
  const value =
    checkout.internal_source ||
    checkout.last_external_source ||
    checkout.direct_source ||
    checkout.first_external_source ||
    checkout.indirect_source ||
    "";
  if (!value) return "ไม่ระบุ";
  const s = value.toLowerCase();
  if (s.includes("video")) return "ShopeeVDO";
  if (s.includes("live")) return "ShopeeLive";
  return value;
}

export function sourceBucket(checkout) {
  const label = sourceLabel(checkout);
  if (label === "ShopeeVDO") return "shopeevdo";
  if (label === "ShopeeLive") return "shopeelive";
  return "social";
}

// checkouts: array of raw checkout objects from the conversion report API.
export function aggregateItems(checkouts) {
  const items = new Map(); // item_id -> agg

  for (const c of checkouts) {
    const label = sourceLabel(c);
    for (const order of c.orders || []) {
      for (const it of order.items || []) {
        const key = it.item_id;
        if (!items.has(key)) {
          items.set(key, {
            item_id: it.item_id,
            item_name: it.item_name,
            shop_name: it.shop_name,
            shop_id: it.shop_id,
            img_code: it.img_code || "",
            qty: 0,
            revenue_thb: 0,
            commission_thb: 0,
            order_lines: 0,
            checkout_ids: new Set(),
            sources: new Map(), // label -> { qty, commission_thb }
            orders: new Map(), // order_sn -> { qty, commission_thb } — this item's share of that order
          });
        }
        const agg = items.get(key);
        agg.qty += it.qty;
        agg.revenue_thb += it.actual_amount / MONEY_SCALE;
        agg.commission_thb += it.capped_brand_commission / MONEY_SCALE;
        agg.order_lines += 1;
        agg.checkout_ids.add(c.checkout_id);

        if (!agg.sources.has(label)) agg.sources.set(label, { qty: 0, commission_thb: 0 });
        const src = agg.sources.get(label);
        src.qty += it.qty;
        src.commission_thb += it.capped_brand_commission / MONEY_SCALE;

        if (!agg.orders.has(order.order_sn)) agg.orders.set(order.order_sn, { qty: 0, commission_thb: 0 });
        const ord = agg.orders.get(order.order_sn);
        ord.qty += it.qty;
        ord.commission_thb += it.capped_brand_commission / MONEY_SCALE;
      }
    }
  }

  const rows = [...items.values()].map((a) => ({
    item_id: a.item_id,
    item_name: a.item_name,
    shop_name: a.shop_name,
    shop_id: a.shop_id,
    img_code: a.img_code,
    image_url: a.img_code ? `https://down-bs-th.img.susercontent.com/${a.img_code}.webp` : "",
    product_url: `https://shopee.co.th/product/${a.shop_id}/${a.item_id}`,
    qty: a.qty,
    revenue_thb: round2(a.revenue_thb),
    commission_thb: round2(a.commission_thb),
    order_lines: a.order_lines,
    checkout_count: a.checkout_ids.size,
    rate: a.revenue_thb ? round1((a.commission_thb / a.revenue_thb) * 100) : 0,
    sources: Object.fromEntries(
      [...a.sources.entries()].map(([label, v]) => [label, { qty: v.qty, commission_thb: round2(v.commission_thb) }])
    ),
    source_buckets: [...new Set([...a.sources.keys()].map((label) => bucketFromLabel(label)))],
    orders: [...a.orders.entries()].map(([order_sn, v]) => ({
      order_sn,
      qty: v.qty,
      commission_thb: round2(v.commission_thb),
    })),
  }));

  return rows;
}

function bucketFromLabel(label) {
  if (label === "ShopeeVDO") return "shopeevdo";
  if (label === "ShopeeLive") return "shopeelive";
  return "social";
}

export function summarize(checkouts) {
  const items = aggregateItems(checkouts);
  const statusCounts = {};
  const shopSet = new Set();
  const orderSet = new Set();

  for (const c of checkouts) {
    statusCounts[c.checkout_status] = (statusCounts[c.checkout_status] || 0) + 1;
    for (const order of c.orders || []) {
      orderSet.add(order.order_sn);
      for (const it of order.items || []) shopSet.add(it.shop_name);
    }
  }

  const totalRevenue = round2(items.reduce((s, r) => s + r.revenue_thb, 0));
  const totalCommission = round2(items.reduce((s, r) => s + r.commission_thb, 0));
  const totalQty = items.reduce((s, r) => s + r.qty, 0);

  return {
    items,
    totals: {
      revenue_thb: totalRevenue,
      commission_thb: totalCommission,
      qty: totalQty,
      unique_items: items.length,
      unique_shops: shopSet.size,
      order_count: orderSet.size,
      checkout_count: checkouts.length,
    },
    status_counts: statusCounts,
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}
function round1(n) {
  return Math.round(n * 10) / 10;
}
