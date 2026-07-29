// ============================================================
// CONFIG.JS — এখানে আপনার তথ্য বসান
// ============================================================
const APP_CONFIG = {
  // আপনার Google Apps Script deploy লিংক (doGet endpoint)
  API_URL: "https://script.google.com/macros/s/AKfycbyZonxQXddjrdO8WRnCBinrIAS-QyAhCo5a15yYiO4Omz_K8XNm_abnQZJAnIEuOhk-/exec",

  // অ্যাপ সম্পর্কে / নির্মাতার তথ্য (About পেজে দেখাবে)
  ABOUT: {
    appName: "Lab Result Live",
    developerName: "আপনার নাম এখানে লিখুন", // <-- এডিট করুন
    designation: "", // যেমন: QA Executive / Software Developer
    organization: "", // প্রতিষ্ঠানের নাম
    contact: "", // ফোন / ইমেইল
    version: "1.0.0",
    note: "Dimensional Stability, Rubbing ও pH টেস্ট রেজাল্ট Google Sheet থেকে সরাসরি নিয়ে দেখানো হয়।"
  },

  // পেজ ১ এ থাকা অবস্থায় কতক্ষণ পরপর অটো-রিফ্রেশ হবে (মিলিসেকেন্ডে)
  AUTO_REFRESH_MS: 30000
};
