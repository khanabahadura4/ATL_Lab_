/**
 * ============================================================
 * Code.gs  —  এই কোডটি আপনার Google Sheet এর
 * Extensions > Apps Script এডিটরে বসান (আপনার আগের কোডের সাথে
 * মার্জ করুন — একই প্রজেক্টে দুইটা doGet() ফাংশন রাখা যাবে না,
 * তাই আগের doGet() থাকলে সেটার লজিক এই doGet() এর ভেতরে নিয়ে আসুন)
 * ============================================================
 *
 * এই স্ক্রিপ্ট নিচের ৩ ধরনের রিকোয়েস্ট হ্যান্ডেল করে (app.js থেকে আসবে):
 *   ?mode=list&page=1&pageSize=2000  -> পেজ অনুযায়ী লট লিস্ট (সবার শেষে এন্ট্রি করা রো আগে)
 *   ?mode=search&q=xxxx              -> Batch/Buyer/Report No/Order No দিয়ে সব ডাটায় সার্চ
 *   ?mode=detail&batch=xxxx          -> নির্দিষ্ট ব্যাচের সব এন্ট্রি সহ ফুল তথ্য
 *
 * আপনার শিটে কোনো Date/Timestamp কলাম নেই — তাই "সাম্প্রতিক" বলতে বোঝানো
 * হয়েছে শিটে সবার শেষে (সবচেয়ে নিচের রো তে) যা এন্ট্রি হয়েছে সেটাকেই।
 */

// ============ CONFIG — আপনার শিট "111" এর হেডার অনুযায়ী বসানো হয়েছে ============
const CONFIG = {
  SHEET_NAME: "111",

  HEADER_ALIASES: {
    shift:       ["Shift"],
    reportNo:    ["Report number", "Report No", "Report Number"],
    buyerName:   ["Buyer", "Buyer Name"],
    orderNo:     ["Order No", "Order Number"],
    batchNo:     ["Batch No", "Batch", "BatchNo"],
    roll:        ["Roll", "Roll No"],
    colour:      ["Colour", "Color"],
    fabricType:  ["Fab. Type", "Fabric Type", "Fab Type"],
    reqGsm:      ["R. GSM", "Req. GSM", "Req GSM"],
    foundGsm:    ["f. GSM", "F. GSM", "Found GSM"],
    reqDia:      ["Req. Dia", "Req Dia"],
    foundDia:    ["F. Dia", "Found Dia"],
    drying:      ["Drying"],
    length:      ["Length"],
    width:       ["Width"],
    twisting:    ["Twisting"],
    quantity:    ["Qty", "Quantity"],
    composition: ["Composition"],
    others:      ["Others"],
    info:        ["INFO", "Info"],
    ph:          ["pH", "PH"],
    dryRubbing:  ["Dry Rubbing Result", "Dry Rubbing"],
    wetRubbing:  ["Wet Rubbing Result", "Wet Rubbing"],
    cfWashSta:   ["CF TO WASH Sta", "CF to Wash Sta", "CF TO WASH STA"],
    cfWashCC:    ["C.C", "CC"],
    cfWashCS:    ["C.S.", "CS"]
  }
};
// ==============================================================================

function doGet(e) {
  try {
    const mode = (e.parameter.mode || "list").toLowerCase();
    let result;

    if (mode === "list") {
      const page = Math.max(1, parseInt(e.parameter.page || "1", 10));
      const pageSize = Math.max(1, parseInt(e.parameter.pageSize || "2000", 10));
      result = { ok: true, ...getPagedBatches(page, pageSize) };
    } else if (mode === "search") {
      const q = (e.parameter.q || "").trim();
      result = { ok: true, batches: searchBatches(q) };
    } else if (mode === "detail") {
      const batch = (e.parameter.batch || "").trim();
      result = { ok: true, entries: getBatchDetail(batch) };
    } else {
      result = { ok: false, error: "Unknown mode: " + mode };
    }

    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ---------- CORE: শিট পড়ে header + rows (রো অর্ডার অক্ষুণ্ণ রেখে) ----------
function readSheetRaw() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.getSheets()[0];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return { headers: [], rows: [] };

  const headers = values[0].map(h => String(h).trim());
  const rows = values.slice(1)
    .map((r, i) => ({ row: r, _idx: i })) // _idx = শিটে আসল অবস্থান (উপর থেকে গণনা)
    .filter(x => x.row.join("") !== "");
  return { headers, rows };
}

function resolveColumnIndex(headers, aliases) {
  const lowerHeaders = headers.map(h => h.toLowerCase());
  for (const alias of aliases) {
    const idx = lowerHeaders.indexOf(alias.toLowerCase());
    if (idx !== -1) return idx;
  }
  return -1;
}

function buildColumnMap(headers) {
  const map = {};
  Object.keys(CONFIG.HEADER_ALIASES).forEach(key => {
    map[key] = resolveColumnIndex(headers, CONFIG.HEADER_ALIASES[key]);
  });
  return map;
}

function getVal(row, colMap, key) {
  const idx = colMap[key];
  if (idx === -1 || idx === undefined) return "";
  let val = row[idx];
  if (val instanceof Date) return Utilities.formatDate(val, Session.getScriptTimeZone(), "dd-MM-yyyy");
  return (val === null || val === undefined) ? "" : val;
}

// ---------- MODE: list (পেজিনেশন সহ; শিটে সবার শেষে এন্ট্রি করা রো আগে দেখাবে) ----------
function getPagedBatches(page, pageSize) {
  const { headers, rows } = readSheetRaw();
  if (!rows.length) return { batches: [], page: 1, pageSize, totalBatches: 0, totalPages: 1 };
  const colMap = buildColumnMap(headers);

  const allBatches = summarizeByBatch(rows, colMap); // নতুন এন্ট্রি আগে (sorted)
  const totalBatches = allBatches.length;
  const totalPages = Math.max(1, Math.ceil(totalBatches / pageSize));
  const safePage = Math.min(page, totalPages);

  const start = (safePage - 1) * pageSize;
  const pageBatches = allBatches.slice(start, start + pageSize);

  return { batches: pageBatches, page: safePage, pageSize, totalBatches, totalPages };
}

// ---------- MODE: search (সব ডাটায় খোঁজে — Batch / Buyer / Report No / Order No) ----------
function searchBatches(query) {
  if (!query) return [];
  const { headers, rows } = readSheetRaw();
  const colMap = buildColumnMap(headers);
  const q = query.toLowerCase();

  const matched = rows.filter(({ row }) => {
    const batch = colMap.batchNo !== -1 ? String(row[colMap.batchNo]).toLowerCase() : "";
    const buyer = colMap.buyerName !== -1 ? String(row[colMap.buyerName]).toLowerCase() : "";
    const report = colMap.reportNo !== -1 ? String(row[colMap.reportNo]).toLowerCase() : "";
    const order = colMap.orderNo !== -1 ? String(row[colMap.orderNo]).toLowerCase() : "";
    return batch.includes(q) || buyer.includes(q) || report.includes(q) || order.includes(q);
  });

  return summarizeByBatch(matched, colMap);
}

// প্রতিটা ব্যাচের সর্বশেষ (সবচেয়ে নিচের) রো টাকে লিস্ট-কার্ডের সামারি হিসেবে ব্যবহার করে
// শিটে যেটা সবার শেষে এন্ট্রি হয়েছে সেটা সবার আগে দেখাবে
function summarizeByBatch(rows, colMap) {
  const byBatch = {};
  rows.forEach(({ row, _idx }) => {
    const batchNo = colMap.batchNo !== -1 ? String(row[colMap.batchNo]) : "N/A";
    const existing = byBatch[batchNo];
    if (!existing || _idx > existing._idx) {
      byBatch[batchNo] = {
        batchNo: batchNo,
        buyerName: getVal(row, colMap, "buyerName"),
        reportNo: getVal(row, colMap, "reportNo"),
        length: getVal(row, colMap, "length"),
        width: getVal(row, colMap, "width"),
        twisting: getVal(row, colMap, "twisting"),
        _idx: _idx
      };
    }
  });

  return Object.values(byBatch)
    .sort((a, b) => b._idx - a._idx) // শিটে যেটা নিচে (নতুন) সেটা আগে
    .map(b => { delete b._idx; return b; });
}

// ---------- MODE: detail (নির্দিষ্ট ব্যাচের সব এন্ট্রি, ফিক্সড ফরম্যাটে) ----------
function getBatchDetail(batchNo) {
  const { headers, rows } = readSheetRaw();
  const colMap = buildColumnMap(headers);
  if (colMap.batchNo === -1) return [];

  const matched = rows
    .filter(({ row }) => String(row[colMap.batchNo]) === String(batchNo))
    .sort((a, b) => b._idx - a._idx); // নতুন এন্ট্রি আগে

  return matched.map(({ row }) => ({
    // ---- Details ----
    shift: getVal(row, colMap, "shift"),
    reportNo: getVal(row, colMap, "reportNo"),
    buyer: getVal(row, colMap, "buyerName"),
    orderNo: getVal(row, colMap, "orderNo"),
    batch: getVal(row, colMap, "batchNo"),
    roll: getVal(row, colMap, "roll"),
    colour: getVal(row, colMap, "colour"),
    fabricType: getVal(row, colMap, "fabricType"),
    reqGsm: getVal(row, colMap, "reqGsm"),
    foundGsm: getVal(row, colMap, "foundGsm"),
    reqDia: getVal(row, colMap, "reqDia"),
    foundDia: getVal(row, colMap, "foundDia"),
    quantity: getVal(row, colMap, "quantity"),
    composition: getVal(row, colMap, "composition"),
    others: getVal(row, colMap, "others"),
    info: getVal(row, colMap, "info"),

    // ---- Result ----
    drying: getVal(row, colMap, "drying"),
    length: getVal(row, colMap, "length"),
    width: getVal(row, colMap, "width"),
    twisting: getVal(row, colMap, "twisting"),
    dryRubbing: getVal(row, colMap, "dryRubbing"),
    wetRubbing: getVal(row, colMap, "wetRubbing"),
    cfWashSta: getVal(row, colMap, "cfWashSta"),
    cfWashCC: getVal(row, colMap, "cfWashCC"),
    cfWashCS: getVal(row, colMap, "cfWashCS"),
    ph: getVal(row, colMap, "ph")
  }));
}
