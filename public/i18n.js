(() => {
  const STORAGE_KEY = 'spdashitem_ui_lang';
  const DICT = {
    'แดชบอร์ด': 'Dashboard',
    'ช่องทาง': 'Channels',
    'ช่องทาง (Channels)': 'Affiliate Channels',
    'เก็บ session cookie ของแต่ละบัญชี Shopee Affiliate ไว้ใน MongoDB Atlas (ไม่ถูกส่งไปที่ไหนอื่นนอกจากนี้) เพื่อให้หน้าแดชบอร์ดดึงรายงานคอมมิชชันของแต่ละร้าน/ช่องได้โดยไม่ต้องล็อกอินซ้ำ': 'Stores each Shopee Affiliate account session cookie in MongoDB Atlas so the dashboard can fetch commission reports without re-logging in.',
    'เพิ่มช่องทางใหม่': 'Add New Channel',
    'ชื่อเรียก (ไม่บังคับ)': 'Label (Optional)',
    'เพิ่มช่องทาง': 'Add Channel',
    'ยังไม่มีช่องทางที่บันทึกไว้ — เพิ่มช่องทางแรกด้านบน': 'No saved channels yet — add your first channel above',
    'สรุปสินค้าขายดี & ค่าคอมมิชชัน': 'Top Products & Commission Summary',
    'ดึงสดจาก Conversion Report ของทุกช่องทางที่บันทึกไว้ — ใช้เลือกว่าจะทำคลิปรีวิว/แนะนำสินค้าตัวไหนต่อ': 'Fetched live from Conversion Reports across all saved channels to help pick products for review.',
    'จากวันที่': 'From Date',
    'ถึงวันที่': 'To Date',
    'โหลดข้อมูล': 'Load Data',
    'วันที่อัปเดตล่าสุด': 'Last Updated',
    '7 วันล่าสุด': 'Last 7 Days',
    '15 วันล่าสุด': 'Last 15 Days',
    '30 วันล่าสุด': 'Last 30 Days',
    'ค่าคอมสะสม (ประมาณการ)': 'Est. Total Commission',
    'ยอดขายรวม': 'Total Sales',
    'จำนวนชิ้นที่ขายได้': 'Items Sold',
    'ช่องทางที่ใช้ดึงข้อมูล': 'Active Channels',
    'สถานะออเดอร์ในชุดข้อมูล:': 'Order Statuses in Dataset:',
    'ทุกช่องทาง': 'All Channels',
    'สินค้าที่น่าทำคลิปต่อ': 'Recommended Products for Content',
    'สองมุมมองที่ต่างกัน — ขายดีสุด vs ทำเงินต่อออเดอร์สูงสุด': 'Two perspectives: Highest Volume vs Highest Commission per Order',
    'ขายดีที่สุด (ตามจำนวนชิ้น) — Top 10': 'Best Sellers (By Units) — Top 10',
    'เหมาะกับคลิปที่เข้าถึงคนกว้าง มีดีมานด์พิสูจน์แล้ว': 'Ideal for broad-reach videos with proven demand',
    'ทำค่าคอมสูงสุด — Top 10': 'Highest Commission — Top 10',
    'เหมาะกับคลิปรีวิวเจาะกลุ่ม ได้ค่าคอมต่อออเดอร์คุ้มกว่า': 'Ideal for targeted reviews with higher commission per order',
    'เลือกทั้งหมด': 'Select All',
    'รายการสินค้าทั้งหมด': 'All Products',
    'คลิกหัวตารางเพื่อเรียงลำดับ': 'Click column headers to sort',
    'กรองตามช่องทาง:': 'Filter by Channel:',
    'จำนวนการสั่งซื้อ': 'Order Count',
    'เรียงจากจำนวนชิ้นน้อยไปมาก ต่อ 1 ออเดอร์': 'Sorted by units per order ascending',
    'สินค้า': 'Product',
    'สินค้าที่ถูกขาย': 'Products Sold',
    'ออเดอร์ทั้งหมด': 'Total Orders',
    'ยอดขาย (฿)': 'Sales (฿)',
    'คอม (฿)': 'Comm. (฿)',
    'ค่าคอม (฿)': 'Commission (฿)',
    'อัตราคอม': 'Comm. Rate',
    'ลิงก์': 'Link',
    'ออเดอร์': 'Orders',
    'จำนวนชิ้น': 'Units',
    'สรุปสินค้าขายดี & ค่าคอมมิชชัน': 'Best Sellers & Commission Summary',
    'คัดลอกที่เลือก (': 'Copy Selected (',
    'คัดลอกลิงก์ที่เลือก (': 'Copy Selected Links (',
    'ยังไม่มีช่องทางที่บันทึกไว้ — ไปที่หน้า': 'No saved channels yet — go to',
    'เพื่อเพิ่ม cookie ก่อน': 'to add a cookie first',
    'Cookie (จาก DevTools › Network › request ไปที่ affiliate.shopee.co.th)': 'Cookie (from DevTools › Network › request to affiliate.shopee.co.th)',
    'ระบบจะเรียก': 'The system will call',
    'ด้วย cookie นี้เพื่อยืนยันตัวตนและดึงชื่อบัญชีอัตโนมัติ': 'with this cookie to verify identity and fetch your account name automatically',
  };
  const PH = {
    'SPC_F=...; SPC_U=...; SPC_ST=...; csrftoken=... (วางค่าทั้งหมดจาก header Cookie)': 'SPC_F=...; SPC_U=...; SPC_ST=...; csrftoken=... (paste full Cookie header value)',
    'เช่น ช่องหลัก, ทีมงาน A': 'e.g. Main Channel, Team A',
    'ค้นหาชื่อสินค้าหรือร้านค้า...': 'Search product name or shop...',
  };
  const origT = new WeakMap();
  const origP = new WeakMap();
  let lang = localStorage.getItem(STORAGE_KEY) === 'th' ? 'th' : 'en';
  let applying = false;

  function translateTree(root) {
    applying = true;
    try {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const tag = n.parentElement?.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') continue;
        if (!origT.has(n)) origT.set(n, n.nodeValue);
        const raw = origT.get(n);
        const tr = raw.trim();
        if (tr && lang === 'en' && DICT[tr]) n.nodeValue = raw.replace(tr, DICT[tr]);
        else if (lang === 'th') n.nodeValue = raw;
      }
      root.querySelectorAll('input[placeholder]').forEach((el) => {
        if (!origP.has(el)) origP.set(el, el.getAttribute('placeholder') || '');
        const raw = origP.get(el);
        el.setAttribute('placeholder', lang === 'en' && PH[raw] ? PH[raw] : raw);
      });
    } finally {
      applying = false;
    }
  }

  function applyLang(next) {
    lang = next === 'th' ? 'th' : 'en';
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
    translateTree(document.body);
    const th = document.getElementById('sp-lang-th');
    const en = document.getElementById('sp-lang-en');
    if (th && en) {
      th.style.background = lang === 'th' ? '#ee4d2d' : 'transparent';
      th.style.color = lang === 'th' ? '#fff' : '#64748b';
      en.style.background = lang === 'en' ? '#ee4d2d' : 'transparent';
      en.style.color = lang === 'en' ? '#fff' : '#64748b';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('nav, .nav, header');
    if (nav && !document.getElementById('sp-lang-toggle')) {
      const box = document.createElement('div');
      box.id = 'sp-lang-toggle';
      box.style.cssText = 'display:inline-flex;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:2px;gap:2px;margin-left:auto;';
      box.innerHTML =
        '<button type="button" id="sp-lang-th" style="border:none;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">TH</button>' +
        '<button type="button" id="sp-lang-en" style="border:none;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;">ENG</button>';
      nav.appendChild(box);
      document.getElementById('sp-lang-th').addEventListener('click', () => applyLang('th'));
      document.getElementById('sp-lang-en').addEventListener('click', () => applyLang('en'));
    }
    applyLang(lang);
    new MutationObserver(() => {
      if (!applying && lang === 'en') translateTree(document.body);
    }).observe(document.body, { childList: true, subtree: true });
  });
})();
