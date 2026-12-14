# মূল সাইটের (mohammadiadigital.com) সমস্যার নোট

নতুন সফটওয়্যার হুবহু মূল সাইটের মতো রাখা হয়েছে। নিচের সমস্যাগুলো মূল সাইটে পাওয়া গেছে — আপনি বললে যেকোনোটা নম্বর ধরে বদলে দেওয়া যাবে।

## কাজ করে না / এরর
1. Sales order → Actions → **Challan**: কোনো PDF খোলে না, তালিকায় ফিরে যায়।
2. **Transfer** মেনুর পেজ (/Transfer) খুললে সার্ভার এরর (500) দেয়।
3. **SMS Bill Payment → Create new** খুললে সার্ভার এরর (500) দেয়।
4. সব রিপোর্টের PDF-এ বাঁ পাশের **লোগো ছবি ভাঙা** (লাল ✕ দেখায়); ইনভয়েসে "YOUR LOGO HERE" বসানো, আসল লোগো নেই।

## হিসাবের নিয়ম নিয়ে প্রশ্ন
5. **Balance Sheet**: Purchase সম্পদের দিকে, Sales দায়ের দিকে, আর Owner's Equity = স্টকের দাম — হিসাবরক্ষণের সাধারণ নিয়মে ঠিক নয়।
6. **Trial Balance**: Purchase আর Sales-এর মোট সরাসরি বসানো; খরচ, আয়, সম্পদ, লোন, মালিকের বিনিয়োগ থাকলে Debit–Credit মিলবে না।
7. **Profit and Loss**: "Purchase" আর "Net Purchase" একই অঙ্ক (বিক্রিত মালের ক্রয়মূল্য) — নাম বিভ্রান্তিকর।
8. Sales order-এ **PP Offer** হয় পুরো অফার, নয়তো ০ — আংশিক অফার দেওয়া যায় না ("Offer need to be actual amount or 0")।
9. Company-wise due চালু থাকলে Sales order-এ **Pay Amount হয় ০ নয়তো পুরো টাকা** — আংশিক পেমেন্ট নেওয়া যায় না।
10. Sales order-এর মূল হিসাবের ফাংশন (calculateVariousValue) পেজে দুবার লেখা আর দুবারই কমেন্ট করে বন্ধ — আসল হিসাব অন্য ফাইল থেকে আসে; ভবিষ্যতে ভুলের ঝুঁকি।

## রিপোর্টের ফরম্যাট
11. **Daily/Yearly Sales Report**: Sub Total, Total, Grand Total — তিনটা লাইনে একই অঙ্ক, অপ্রয়োজনীয়।
12. **Customer Due Report**: "Customer Due" কলামে দশমিক ছাড়া, "Total Due" কলামে দশমিকসহ — একই অঙ্ক দুবার।
13. **Monthly Sales / Monthly Transaction**: কিছু কলামে কমা ছাড়া সংখ্যা (1263174.00), কিছুতে কমাসহ — অসামঞ্জস্য।
14. **Customer Ledger**: "CC Return" কলামে 0, বাকিগুলোতে 0.00।
15. **POS ইনভয়েস**: কলাম সরু, দাম ভেঙে দুই লাইনে যায় (26,320. / 00)।
16. Sales-এর **Money Receipt**: টাকা ০ হলে "In word ," খালি থাকে।
17. Sales order তালিকায় **Location** কলাম সবসময় "--"।

## বানান ভুল
18. লগইন পেজ: "Inventory **Managment** Software"।
19. Expense Report: "**Vocher** No"।
20. Balance Sheet: "**Assests**"।
21. Employee Leave তালিকা: "**Emplyee**"।
22. Footer: "Copyright Â©" (ভাঙা অক্ষর)।

## রিপোর্ট (দ্বিতীয় দফা)
23. **Product Wise Sales Report** আর **Damage Product Report**: কাস্টমার না বেছে Preview চাপলে শুধু লোডিং ঘোরে, কোনো বার্তা বা PDF আসে না।
24. **SR wise sales summary**: সারিতে "T. Dis" দশমিক ছাড়া (0), মোটে দশমিকসহ (0.00)।
25. **Stock Ledger**: Concern না বাছলে রিপোর্ট আসে না — একটাই Concern, তাই এটা আগে থেকে বাছা থাকা উচিত।
26. **SR Target / SR Commission Report**: Target Type (Category/Company) না বাছলে কিছু দেখায় না, বার্তাও নেই।
27. **Return Order Report**: শিরোনাম দুবার ("Return Order Report" আর "Return report from date…")।
28. MIS Report → **Purchase Return Report** মেনুর লিংক ভাঙা (কোনো পেজ খোলে না)।
29. **Product Price List**: DP/RP/MRP কোনোটা না বাছলে শুধু লাল বার্তা "price type" — আগে থেকে তিনটাই বাছা থাকলে সহজ হয়।
30. **Customer Wise Sales Report**: "Total Due" দশমিক ছাড়া, বাকি সব অঙ্ক দশমিকসহ।
31. **Bank Ledger / Bank Transaction Report**: সাইটে কোনো ব্যাংক যোগ করা নেই, তাই মূল রিপোর্ট যাচাই করা যায়নি — নতুনটায় নিজের মতো বানানো।

## Manager আইডি
32. Manager-এর মেনুতে **"Cash In Hand" দুই জায়গায়** (Management Report আর Accounting Report), দুটো আলাদা রিপোর্ট আর আলাদা ফরম্যাট — বিভ্রান্তিকর। Admin-এর Management Report-এ এটা নেই।
33. Manager **Cash Collection মুছতে পারে না** (Admin পারে), কিন্তু Edit করতে পারে — Edit করেও ভুল টাকা বদলানো যায়, তাই নিয়ন্ত্রণটা আধাআধি।
34. Manager Trial Balance / P&L / Balance Sheet দেখতে পারে না, অথচ Product Wise Benefit (লাভের হিসাব) দেখতে পারে।

## SR আইডি
35. SR **সব কাস্টমার, সব বিক্রি আর সব আদায়** দেখতে পায় — শুধু নিজের কাস্টমার নয়।
36. SR-এর ড্যাশবোর্ডে **Purchase আর Expense-এর অঙ্ক** আর Expense/Income চার্টও দেখা যায় — এগুলো SR-এর জানার কথা নয়।
37. SR **Sales order Edit** করতে পারে, আর কাস্টমারের **Opening Due ও Due Limit** বদলাতে পারে — বাকির হিসাব ও সীমা SR নিজেই বদলে ফেলতে পারে।
38. SR নিজের হাতে থাকা (SR Visit) মালের হিসাব বা নিজের বিক্রির রিপোর্ট দেখতে পারে না — কোনো রিপোর্টই নেই।

## নতুন সফটওয়্যারে যা ঠিক আছে / ঠিক করা হয়েছে
- ১, ২, ৩, ৪ আর ২৮ নম্বর (Challan, Transfer, SMS Bill → Create new, PDF-এর লোগো, Purchase Return Report লিংক) নতুন সফটওয়্যারে কাজ করে।
39. **Transfer** (ঠিক করা হয়েছে): আগে Transfer করলে ফোন শুধু পাঠানো Concern-এর স্টক থেকে বাদ যেত, যে Concern-এ পাঠানো হলো তার স্টকে যোগ হতো না। এখন সেভ করার সাথে সাথে ফোনগুলো সেই Concern-এর স্টকে যোগ হয় (প্রোডাক্ট, কোম্পানি, ক্যাটাগরি, কালার না থাকলে নাম ধরে তৈরি হয়), সেখানে Transfer পেজে "Received transfers" আর Transfer Report-এ "In" হিসেবে দেখায়, Stock Ledger-এ "Transfer In" কলাম আছে। ইন্টারনেটের কারণে না পৌঁছালে Transfer পেজে "আবার পাঠান" বোতাম থাকে।
40. **Transfer Report** (ঠিক করা হয়েছে): From আর To কলাম সবসময় "—" দেখাত; এখন Concern-এর নাম দেখায়।
41. **MIS রিপোর্টের PDF** (পুরনোটার মতো করা হয়েছে): প্রতিটি রিপোর্টের মাথা (নাম, ঠিকানা, মোবাইল), তারিখ, দাগ, শিরোনামের বাক্স, টেবিলের মাথার রঙ (#C0C0C0 বা #D3D3D3), লেখার মাপ আর নিচের "Printed By … / i of N" পুরনো সফটওয়্যারের PDF থেকে মেপে একই জায়গায় বসানো হয়েছে, প্রতি পাতায়। মাপগুলো `public/index.html`-এর `RSF`-এ আছে; যে রিপোর্টের পুরনো PDF পাওয়া যায়নি সেগুলো `RSD` (Daily Purchase-এর ধরন) নেয়।
