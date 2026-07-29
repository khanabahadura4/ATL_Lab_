# Lab Result Live — সেটআপ গাইড

এই অ্যাপটি আপনার Google Sheet এর Dimensional Stability Test রেজাল্ট মোবাইল অ্যাপে লাইভ দেখায়।

## যা যা তৈরি করা আছে
- `www/` → অ্যাপের UI (HTML, CSS, JS) — সার্চ, লিস্ট, ডিটেইল, WhatsApp শেয়ার, Dark/Light থিম
- `android/` → রেডি Android (Capacitor) প্রজেক্ট
- `.github/workflows/build-apk.yml` → GitHub Actions, যেটা রান করলে অটোমেটিক APK বানিয়ে দেবে
- `google-apps-script/Code.gs` → আপনার Google Sheet এর Apps Script এ বসানোর কোড

---

## ধাপ ১: Google Apps Script কানেক্ট করা

1. আপনার Google Sheet খুলুন → **Extensions > Apps Script**
2. `google-apps-script/Code.gs` ফাইলের পুরো কোড কপি করে আপনার Apps Script প্রজেক্টে বসান।
   - ⚠️ যদি আপনার আগে থেকেই একটা `doGet()` ফাংশন থাকে, তাহলে দুইটা `doGet()` একসাথে রাখা যাবে না — আগেরটার প্রয়োজনীয় লজিক নতুন `doGet()` এর ভেতরে মার্জ করে দিন।
3. কোডের উপরের দিকে থাকা `CONFIG` অংশে:
   - `SHEET_NAME` — আপনার ডাটা শিটের নাম বসান
   - `HEADER_ALIASES` — আপনার শিটের কলাম হেডারের নামগুলো ঠিক আছে কিনা মিলিয়ে নিন (Batch No, Buyer Name, Date, ATL Number, Length, Width, Twisting)। না মিললে সেখানে আপনার আসল হেডার নাম যোগ করে দিন।
4. **Deploy > Manage deployments > Edit (✏️) > Version: New version > Deploy**
   - (নতুন কোড রিফ্লেক্ট করতে অবশ্যই নতুন version ডিপ্লয় করতে হবে, existing URL একই থাকবে)
   - Access: **Anyone** সিলেক্ট করা আছে কিনা নিশ্চিত করুন

---

## ধাপ ২: অ্যাপের কনফিগ বসানো

`www/config.js` ফাইলে:
- `API_URL` → আপনার Apps Script deploy লিংক (ইতিমধ্যে বসানো আছে)
- `ABOUT.developerName`, `designation`, `organization`, `contact` → আপনার নিজের তথ্য বসান (About পেজে দেখাবে)
- `RECENT_DAYS` → কতদিনের ডাটা ডিফল্ট লাইভ দেখাবে (এখন ৫)
- `AUTO_REFRESH_MS` → কত মিলিসেকেন্ড পরপর অটো-রিফ্রেশ হবে

---

## ধাপ ৩: GitHub এ আপলোড করে APK বানানো

1. GitHub এ একটা নতুন **repository** বানান (Public বা Private যেকোনো একটা)
2. এই পুরো ফোল্ডারটা সেই repo তে push করুন:
   ```bash
   git init
   git add .
   git commit -m "Lab Result Live app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
3. GitHub repo তে যান → **Actions** ট্যাব → "Build Android APK" workflow অটো রান হবে (কয়েক মিনিট লাগবে)
4. রান শেষ হলে সেই workflow run এর ভেতরে নিচে **Artifacts** সেকশনে `lab-result-live-debug-apk` নামে ফাইল পাবেন — ডাউনলোড করে ফোনে ইন্সটল করুন (Unknown Sources অন করতে হতে পারে)

> চাইলে GitHub এর **Actions** ট্যাব থেকে ম্যানুয়ালিও রান করাতে পারবেন ("Run workflow" বাটন দিয়ে) — এটা `workflow_dispatch` হিসেবে সেট করা আছে।

---

## অ্যাপ কীভাবে কাজ করে

- **হোম স্ক্রিন**: সব লট নতুন তারিখ থেকে পুরনো ক্রমে দেখাবে, পেজ আকারে — প্রতি পেজে ২০০০ টি লট। নিচে ◀ আগের / পরের ▶ বাটন দিয়ে পেজ বদলানো যাবে। শুধু ১ম পেজে থাকা অবস্থায় প্রতি ৩০ সেকেন্ড পরপর অটো রিফ্রেশ হয় (নতুন এন্ট্রি এলে লাইভ দেখাবে)।
- **সার্চ**: উপরের সার্চ বক্সে Batch No / Buyer Name / ATL Number লিখলে পুরো শিটের সব (পুরনো-নতুন সব) ডাটা থেকে খুঁজে বের করবে। টাইপ থামানোর ৬০০ms পর সার্চ হবে (প্রতি অক্ষরে না) — এতে বার বার রিফ্রেশ/বাফারিং হবে না।
- **ব্যাচে ক্লিক**: ফিক্সড ফরম্যাটে দুই ভাগে দেখাবে —
  - **Details**: Buyer, Date, Order No, Req. GSM, Found GSM, Batch, Quantity, Req. Dia, Composition, Colour, Fabric type, Report No
  - **Result**: Dimensional Stability (Length/Width/Twisting — Dry ও Wet), Rubbing (CF to Wash) ST ও CC, pH
  - কোনো ফিল্ড খালি থাকলে সেটা এমনিতেই দেখাবে না।
- **WhatsApp শেয়ার**: ডিটেইল পেজ থেকে বাটনে চাপলে সেই রেজাল্ট টেক্সট আকারে WhatsApp এ শেয়ার করার অপশন আসবে।
- **থিম**: উপরে ডানে চাঁদ/সূর্য আইকনে ক্লিক করলে Dark/Light মোড বদলাবে।
- **About**: উপরে বামে ℹ️ আইকনে ক্লিক করলে নির্মাতার তথ্য দেখাবে (config.js এ যা বসাবেন)।

### Detail পেজের ফিল্ড মেলানো
`Code.gs` এর `HEADER_ALIASES` এ Details ও Result সেকশনের প্রতিটা ফিল্ডের (orderNo, reqGsm, lengthDry, rubbingST, ph ইত্যাদি) জন্য সম্ভাব্য হেডার নাম দেওয়া আছে। আপনার শিটের আসল কলাম হেডার এগুলোর সাথে না মিললে, সংশ্লিষ্ট key এর লিস্টে আপনার আসল হেডার নাম যোগ করে দিন — তাহলেই ডাটা ঠিকমতো উঠে আসবে।

---

## যদি ডাটা লোড না হয়
- `config.js` এর `API_URL` ঠিক আছে কিনা চেক করুন
- Apps Script deploy করার সময় Access = **Anyone** সিলেক্ট করা আছে কিনা দেখুন
- Sheet এর হেডার নামগুলো `Code.gs` এর `HEADER_ALIASES` এর সাথে মিলছে কিনা দেখুন
- Date কলামের ভ্যালু আসলেই Date টাইপ (বা Date হিসেবে পার্স করা যায় এমন) কিনা নিশ্চিত করুন — এটার উপর ভিত্তি করেই "শেষ ৫ দিন" ফিল্টার হয়
