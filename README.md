# Mohammadia Digital IMS

মোবাইল ডিলার ব্যবসার জন্য Inventory Management Software — একাধিক Concern (প্রতিটা কোম্পানির ডিলারশিপ আলাদা), IMEI-ভিত্তিক স্টক, ক্রয়-বিক্রি, আদায়, বাকি, রিপোর্ট আর হিসাব। Cloudflare Workers + D1 ডেটাবেজে চলে।

## গঠন

| ফাইল | কী |
| --- | --- |
| `public/index.html` | পুরো অ্যাপ (স্ক্রিন, হিসাব, রিপোর্ট, PDF) |
| `src/worker.js` | সার্ভার API: লগইন, পাসওয়ার্ড এনক্রিপশন, ডেটা সংরক্ষণ, Super Admin কাজ |
| `schema.sql` | ডেটাবেজের টেবিল (D1 `mohammadia-ims-db`-এ বসানো আছে) |
| `wrangler.jsonc` | Cloudflare সেটিং |
| `NOTES.md` | পুরনো সাইটের সমস্যার তালিকা |

## প্রথমবার Cloudflare-এ চালু করা (একবারই)

1. dash.cloudflare.com → **Workers & Pages** → **Create** → **Import a repository**
2. GitHub থেকে **Sobuj71/mohammadia-ims** বাছুন
3. Project name: `mohammadia-ims` · Build command: ফাঁকা · Deploy command: `npx wrangler deploy`
4. **Deploy** চাপুন। কয়েক মিনিটে ঠিকানা পাবেন: `https://mohammadia-ims.<আপনার-নাম>.workers.dev`
5. প্রথমবার ঠিকানাটা খুললে "প্রথমবার সেটআপ" পেজ আসবে — মূল প্রতিষ্ঠান, প্রথম Concern আর নিজের Super Admin আইডি তৈরি করুন। **ঠিকানা পাওয়ার সাথে সাথেই এটা করুন**, কারণ সেটআপ যে আগে করবে সেই Super Admin হবে।

এরপর GitHub-এ প্রতিটা আপডেট নিজে থেকেই সাইটে চলে যাবে।

## নিরাপত্তা

- পাসওয়ার্ড PBKDF2 দিয়ে এনক্রিপ্ট করে রাখা হয়; কেউই (Super Admin-ও না) আসল পাসওয়ার্ড দেখতে পায় না, শুধু রিসেট করতে পারে।
- SR সার্ভার থেকেই শুধু নিজের Concern-এর কাস্টমার, বিক্রি আর আদায়ে লিখতে পারে; কিছু মুছতে পারে না।
- একই সময়ে দুজন একই জিনিস (যেমন একই IMEI) বিক্রি করলে দ্বিতীয়জনেরটা আটকে যায়।
- প্রতিটা লগইন, মোছা আর আইডি পরিবর্তন Activity Log-এ থাকে।
- **নিয়মিত Backup নিন** (Super Admin → Backup & Restore)।

## লোকাল টেস্ট

```
npm install
npx wrangler d1 execute mohammadia-ims-db --local --file schema.sql
npx wrangler dev --local
```
