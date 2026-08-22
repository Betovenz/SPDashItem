const MONEY_SCALE = 100000;

// checkouts: array of raw checkout objects from the conversion report API.
export function aggregateItems(checkouts) {
  const items = new Map(); // item_id -> agg

  for (const c of checkouts) {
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
          });
        }
        const agg = items.get(key);
        agg.qty += it.qty;
        agg.revenue_thb += it.actual_amount / MONEY_SCALE;
        agg.commission_thb += it.capped_brand_commission / MONEY_SCALE;
        agg.order_lines += 1;
        agg.checkout_ids.add(c.checkout_id);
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
  }));

  return rows;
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
