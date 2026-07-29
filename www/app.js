// ============================================================
// APP.JS — মূল অ্যাপ লজিক
// Google Apps Script থেকে ডাটা আনার API কনট্রাক্ট (Code.gs দেখুন):
//   GET ?mode=list&page=1&pageSize=2000   -> পেজ অনুযায়ী লট লিস্ট (নতুন তারিখ আগে)
//   GET ?mode=search&q=xxxx               -> সব ডাটা থেকে সার্চ (Batch/Buyer/ATL)
//   GET ?mode=detail&batch=xxxx           -> নির্দিষ্ট ব্যাচের সম্পূর্ণ তথ্য
// ============================================================

const state = {
  mode: "list",      // list | search
  page: 1,
  pageSize: 2000,
  totalPages: 1,
  searchQuery: "",
  refreshTimer: null,
  requestSeq: 0       // race-condition guard: শুধু সর্বশেষ রিকোয়েস্টের ফলাফল রেন্ডার হবে
};

const els = {
  list: document.getElementById("listContainer"),
  status: document.getElementById("statusLine"),
  search: document.getElementById("searchInput"),
  searchClear: document.getElementById("searchClear"),
  refreshBtn: document.getElementById("refreshBtn"),
  themeBtn: document.getElementById("themeBtn"),
  aboutBtn: document.getElementById("aboutBtn"),
  paginationBar: document.getElementById("paginationBar"),
  prevPageBtn: document.getElementById("prevPageBtn"),
  nextPageBtn: document.getElementById("nextPageBtn"),
  pageIndicator: document.getElementById("pageIndicator"),
  detailModal: document.getElementById("detailModal"),
  detailTitle: document.getElementById("detailTitle"),
  detailBody: document.getElementById("detailBody"),
  closeDetail: document.getElementById("closeDetail"),
  shareWhatsapp: document.getElementById("shareWhatsapp"),
  aboutModal: document.getElementById("aboutModal"),
  aboutBody: document.getElementById("aboutBody"),
  closeAbout: document.getElementById("closeAbout")
};

// ---------- THEME ----------
function initTheme() {
  const saved = localStorage.getItem("theme") || "light";
  document.body.classList.toggle("dark", saved === "dark");
  els.themeBtn.textContent = saved === "dark" ? "☀️" : "🌙";
}
els.themeBtn.addEventListener("click", () => {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem("theme", isDark ? "dark" : "light");
  els.themeBtn.textContent = isDark ? "☀️" : "🌙";
});

// ---------- COLOR FOR BUYER NAME (deterministic) ----------
const PALETTE = ["#2563eb","#7c3aed","#db2777","#dc2626","#d97706","#16a34a","#0891b2","#4338ca","#c026d3","#059669"];
function colorForName(name) {
  if (!name) return PALETTE[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

// ---------- FETCH HELPER (race-safe: পুরনো ধীরগতির রেসপন্স ইগনোর হবে) ----------
async function fetchJSON(params) {
  const url = new URL(APP_CONFIG.API_URL);
  Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error("Network error: " + res.status);
  const data = await res.json();
  if (!data || data.ok === false) throw new Error(data && data.error ? data.error : "Unknown API error");
  return data;
}

async function loadList(page) {
  state.mode = "list";
  state.page = page || 1;
  const mySeq = ++state.requestSeq;

  els.status.textContent = "লোড হচ্ছে...";
  try {
    const data = await fetchJSON({ mode: "list", page: state.page, pageSize: state.pageSize });
    if (mySeq !== state.requestSeq) return; // পরে আরেকটা নতুন রিকোয়েস্ট শুরু হয়ে গেছে, এই পুরনোটা বাদ

    state.totalPages = data.totalPages || 1;
    renderList(data.batches || []);
    els.status.textContent = `মোট ${data.totalBatches ?? (data.batches || []).length} টি লট`;
    updatePaginationUI();
  } catch (err) {
    if (mySeq !== state.requestSeq) return;
    showError(err);
  }
}

async function doSearch(q) {
  state.mode = "search";
  state.searchQuery = q;
  const mySeq = ++state.requestSeq;

  els.status.textContent = `"${q}" খোঁজা হচ্ছে...`;
  try {
    const data = await fetchJSON({ mode: "search", q });
    if (mySeq !== state.requestSeq) return;

    renderList(data.batches || []);
    els.status.textContent = `"${q}" এর জন্য ${(data.batches || []).length} টি ফলাফল পাওয়া গেছে`;
    els.paginationBar.classList.add("hidden");
  } catch (err) {
    if (mySeq !== state.requestSeq) return;
    showError(err);
  }
}

function showError(err) {
  console.error(err);
  els.status.textContent = "ডাটা লোড করা যায়নি — ইন্টারনেট বা লিংক চেক করুন";
  els.list.innerHTML = `<div class="error-state">⚠️ ডাটা লোড করতে সমস্যা হয়েছে।<br>${err.message || ""}</div>`;
}

// ---------- PAGINATION UI ----------
function updatePaginationUI() {
  if (state.mode !== "list") {
    els.paginationBar.classList.add("hidden");
    return;
  }
  els.paginationBar.classList.remove("hidden");
  els.pageIndicator.textContent = `Page ${state.page} / ${state.totalPages}`;
  els.prevPageBtn.disabled = state.page <= 1;
  els.nextPageBtn.disabled = state.page >= state.totalPages;
}

els.prevPageBtn.addEventListener("click", () => {
  if (state.page > 1) {
    loadList(state.page - 1);
    els.list.scrollIntoView({ behavior: "smooth" });
  }
});
els.nextPageBtn.addEventListener("click", () => {
  if (state.page < state.totalPages) {
    loadList(state.page + 1);
    els.list.scrollIntoView({ behavior: "smooth" });
  }
});

// ---------- RENDER LIST ----------
function renderList(batches) {
  if (!batches.length) {
    els.list.innerHTML = `<div class="empty-state">কোনো ডাটা পাওয়া যায়নি।</div>`;
    return;
  }
  els.list.innerHTML = batches.map(b => `
    <div class="batch-card" style="border-left-color:${colorForName(b.buyerName)}" data-batch="${encodeURIComponent(b.batchNo)}">
      <div class="batch-card-top">
        <span class="batch-no">${escapeHtml(b.batchNo || "-")}</span>
        <span class="batch-date">${b.reportNo ? "Report: " + escapeHtml(b.reportNo) : ""}</span>
      </div>
      <span class="buyer-chip" style="background:${colorForName(b.buyerName)}">${escapeHtml(b.buyerName || "Unknown Buyer")}</span>
      <div class="dst-row">
        <span><b>Length:</b>${escapeHtml(b.length ?? "-")}</span>
        <span><b>Width:</b>${escapeHtml(b.width ?? "-")}</span>
        <span><b>Twisting:</b>${escapeHtml(b.twisting ?? "-")}</span>
      </div>
    </div>
  `).join("");

  els.list.querySelectorAll(".batch-card").forEach(card => {
    card.addEventListener("click", () => openDetail(decodeURIComponent(card.dataset.batch)));
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[s]));
}

// ---------- DETAIL MODAL ----------
async function openDetail(batchNo) {
  els.detailTitle.textContent = `Batch: ${batchNo}`;
  els.detailBody.innerHTML = `<div class="empty-state">লোড হচ্ছে...</div>`;
  els.detailModal.classList.remove("hidden");
  try {
    const data = await fetchJSON({ mode: "detail", batch: batchNo });
    renderDetail(data.entries || []);
  } catch (err) {
    els.detailBody.innerHTML = `<div class="error-state">⚠️ তথ্য লোড করা যায়নি।</div>`;
  }
}

// একটা ফিল্ড row বানানোর হেল্পার — খালি হলে দেখাবে না
function fieldRow(label, value) {
  if (value === undefined || value === null || value === "") return "";
  return `<div class="entry-field"><span class="k">${escapeHtml(label)}</span><span class="v">${escapeHtml(value)}</span></div>`;
}

// ফিক্সড ফরম্যাট: Details + Result — সব সময় একই সাজানো লেআউট
function renderDetail(entries) {
  if (!entries.length) {
    els.detailBody.innerHTML = `<div class="empty-state">এই ব্যাচের কোনো বিস্তারিত তথ্য পাওয়া যায়নি।</div>`;
    return;
  }

  els.detailBody.innerHTML = entries.map(e => `
    <div class="entry-card">
      <div class="section-title">Details</div>
      ${fieldRow("Shift", e.shift)}
      ${fieldRow("Report No", e.reportNo)}
      ${fieldRow("Buyer", e.buyer)}
      ${fieldRow("Order No", e.orderNo)}
      ${fieldRow("Batch", e.batch)}
      ${fieldRow("Roll", e.roll)}
      ${fieldRow("Colour", e.colour)}
      ${fieldRow("Fabric type", e.fabricType)}
      ${fieldRow("Req. GSM", e.reqGsm)}
      ${fieldRow("Found GSM", e.foundGsm)}
      ${fieldRow("Req. Dia", e.reqDia)}
      ${fieldRow("Found Dia", e.foundDia)}
      ${fieldRow("Qty", e.quantity)}
      ${fieldRow("Composition", e.composition)}
      ${fieldRow("Others", e.others)}
      ${fieldRow("INFO", e.info)}

      <div class="section-title">Result</div>
      <div class="subsection-title">Dimensional Stability</div>
      ${fieldRow("Drying", e.drying)}
      ${fieldRow("Length", e.length)}
      ${fieldRow("Width", e.width)}
      ${fieldRow("Twisting", e.twisting)}

      <div class="subsection-title">Rubbing</div>
      ${fieldRow("Dry Rubbing Result", e.dryRubbing)}
      ${fieldRow("Wet Rubbing Result", e.wetRubbing)}

      <div class="subsection-title">CF to Wash</div>
      ${fieldRow("Sta", e.cfWashSta)}
      ${fieldRow("C.C", e.cfWashCC)}
      ${fieldRow("C.S.", e.cfWashCS)}

      <div class="subsection-title">pH</div>
      ${fieldRow("pH Result", e.ph)}
    </div>
  `).join("");
}

els.closeDetail.addEventListener("click", () => {
  els.detailModal.classList.add("hidden");
});

// ---------- WHATSAPP SHARE ----------
els.shareWhatsapp.addEventListener("click", () => {
  const text = buildShareText();
  const encoded = encodeURIComponent(text);
  window.open(`https://wa.me/?text=${encoded}`, "_blank");
});

function buildShareText() {
  const title = els.detailTitle.textContent;
  const blocks = els.detailBody.querySelectorAll(".entry-card");
  let text = `*${APP_CONFIG.ABOUT.appName} - Result*\n${title}\n\n`;
  blocks.forEach((block, i) => {
    if (blocks.length > 1) text += `--- Entry ${i + 1} ---\n`;
    block.childNodes.forEach(node => {
      if (!node.classList) return;
      if (node.classList.contains("section-title") || node.classList.contains("subsection-title")) {
        text += `\n*${node.textContent}*\n`;
      } else if (node.classList.contains("entry-field")) {
        const k = node.querySelector(".k").textContent;
        const v = node.querySelector(".v").textContent;
        text += `${k}: ${v}\n`;
      }
    });
    text += `\n`;
  });
  return text.trim();
}

// ---------- ABOUT ----------
function renderAbout() {
  const a = APP_CONFIG.ABOUT;
  els.aboutBody.innerHTML = `
    <p><b>App:</b> ${escapeHtml(a.appName)} (v${escapeHtml(a.version)})</p>
    <p><b>Developer:</b> ${escapeHtml(a.developerName)}</p>
    ${a.designation ? `<p><b>Designation:</b> ${escapeHtml(a.designation)}</p>` : ""}
    ${a.organization ? `<p><b>Organization:</b> ${escapeHtml(a.organization)}</p>` : ""}
    ${a.contact ? `<p><b>Contact:</b> ${escapeHtml(a.contact)}</p>` : ""}
    <p>${escapeHtml(a.note)}</p>
  `;
}
els.aboutBtn.addEventListener("click", () => {
  renderAbout();
  els.aboutModal.classList.remove("hidden");
});
els.closeAbout.addEventListener("click", () => els.aboutModal.classList.add("hidden"));

// ---------- SEARCH (debounced + race-safe, বার বার রিফ্রেশ/বাফারিং বন্ধ) ----------
let searchDebounce = null;
els.search.addEventListener("input", (e) => {
  const q = e.target.value.trim();
  els.searchClear.style.display = q ? "block" : "none";

  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    if (q.length === 0) {
      loadList(1);
    } else {
      doSearch(q);
    }
  }, 600); // টাইপ করা শেষ হওয়ার পর ৬০০ms অপেক্ষা করবে, প্রতি অক্ষরে রিকোয়েস্ট যাবে না
});
els.searchClear.addEventListener("click", () => {
  els.search.value = "";
  els.searchClear.style.display = "none";
  loadList(1);
});

// ---------- MANUAL REFRESH ----------
els.refreshBtn.addEventListener("click", () => {
  if (state.mode === "search" && state.searchQuery) {
    doSearch(state.searchQuery);
  } else {
    loadList(state.page);
  }
});

// ---------- AUTO REFRESH (শুধু ১ম পেজে, লিস্ট মোডে থাকলে; সার্চের সময় বন্ধ থাকবে) ----------
function startAutoRefresh() {
  if (state.refreshTimer) clearInterval(state.refreshTimer);
  state.refreshTimer = setInterval(() => {
    if (state.mode === "list" && state.page === 1) {
      loadList(1);
    }
  }, APP_CONFIG.AUTO_REFRESH_MS);
}

// ---------- INIT ----------
initTheme();
loadList(1);
startAutoRefresh();
