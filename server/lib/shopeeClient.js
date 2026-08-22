const BASE = "https://affiliate.shopee.co.th";

function headers(cookie) {
  return {
    accept: "application/json, text/plain, */*",
    "accept-language": "th,en;q=0.9",
    "affiliate-program-type": "1",
    cookie,
    referer: `${BASE}/report/conversion_report`,
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36",
  };
}

export class ShopeeApiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export async function getProfile(cookie) {
  const res = await fetch(`${BASE}/api/v3/user/profile`, { headers: headers(cookie) });
  if (!res.ok) throw new ShopeeApiError(`HTTP ${res.status}`, res.status);
  const json = await res.json();
  if (json.code !== 0) throw new ShopeeApiError(json.msg || "profile lookup failed", json.code);
  return {
    name: json.data.name || json.data.shopee_user_name || "",
    affiliate_id: json.data.affiliate_id || "",
    raw: json.data,
  };
}

export async function getConversionReportPage(cookie, { pageNum = 1, pageSize = 20, purchaseTimeS, purchaseTimeE }) {
  const url = new URL(`${BASE}/api/v3/report/list`);
  url.searchParams.set("page_size", String(pageSize));
  url.searchParams.set("page_num", String(pageNum));
  url.searchParams.set("purchase_time_s", String(purchaseTimeS));
  url.searchParams.set("purchase_time_e", String(purchaseTimeE));
  url.searchParams.set("version", "1");

  const res = await fetch(url, { headers: headers(cookie) });
  if (!res.ok) throw new ShopeeApiError(`HTTP ${res.status}`, res.status);
  const json = await res.json();
  if (json.code !== 0) throw new ShopeeApiError(json.msg || "report lookup failed", json.code);
  return json.data; // { page_num, page_size, total_count, list }
}

// Pages through the conversion report for one channel, page_num=1,2,3,... until a
// page comes back with no rows left — never stops early on a total_count guess.
// hardPageLimit is only a runaway-loop safety net, not a real cap (500 pages * 20 = 10,000 orders).
export async function getAllConversions(cookie, { purchaseTimeS, purchaseTimeE, pageSize = 20, hardPageLimit = 500 }) {
  const checkouts = new Map();
  let totalCount = 0;
  let pageNum = 1;
  while (pageNum <= hardPageLimit) {
    const data = await getConversionReportPage(cookie, { pageNum, pageSize, purchaseTimeS, purchaseTimeE });
    totalCount = data.total_count;
    if (!data.list || data.list.length === 0) break;
    for (const c of data.list) checkouts.set(c.checkout_id, c);
    pageNum++;
  }
  return { totalCount, checkouts: [...checkouts.values()] };
}
