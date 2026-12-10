# মূল সাইটের (mohammadiadigital.com) সমস্যার নোট

নিচের সমস্যাগুলো মূল সাইটে পাওয়া গেছে। নতুন সফটওয়্যারে এগুলোর কী অবস্থা, তা এই অংশে লেখা আছে।

## নতুন সফটওয়্যারে অবস্থা (১০ ডিসেম্বর ২০২৬ যাচাই)

নমুনা ডেটা দিয়ে Super Admin, Manager আর SR তিন আইডিতে প্রতিটা পেজ খুলে যাচাই করা হয়েছে; কোনো পেজে এরর নেই।

- **নতুন সফটওয়্যারে আগেই ঠিক ছিল:** ১–১৫, ১৭–৩৪, ৩৬, ৩৮। (Challan, Transfer, SMS Bill খোলে; হিসাবরক্ষণের নিয়মে Trial Balance মেলে; আংশিক Offer ও Pay দেওয়া যায়; বানান ঠিক; রিপোর্টে একই অঙ্ক দুবার নেই, সংখ্যার ফরম্যাট এক রকম; Cash In Hand একটাই; Manager Cash Collection Edit/Delete করতে পারে না; Manager লাভের রিপোর্ট দেখে না; SR-এর ড্যাশবোর্ডে শুধু নিজের বিক্রি ও আদায়; SR Visit Report আছে।)
- **এবার ঠিক করা হলো:**
  - ১৬: Money Receipt-এ "In word ," বাদ; টাকা ০ হলে "Zero Taka Only" লেখা আসে।
  - Customer Wise / Product Wise Sales Report-এর Sub Total সারিতে U. Price যোগ করে দেখাচ্ছিল (অর্থহীন অঙ্ক) — সেই ঘর এখন ফাঁকা।
  - SR Wise Customer Sales Summary: টাকা অন্য রিপোর্টের মতো 105,100.00 ফরম্যাটে, মোটের সারির নাম "Total :"।
  - ৩৫: SR এখন সার্ভার থেকেই শুধু নিজের কাস্টমার, তাদের বিক্রি, আদায়, ফেরত আর নিজের Target/Visit পায়। Purchase, Expense, Supplier, ব্যাংক লেনদেন, Opening Cash, অন্য SR-এর কাস্টমার — কিছুই SR-এর ফোন/ব্রাউজারে যায় না।
  - ৩৭: সার্ভার নিজেই আটকায় — SR আগের বিক্রি বা আদায় বদলাতে পারে না, অন্যের কাস্টমারে বিক্রি লিখতে পারে না, কাস্টমারের Opening Due / Due Limit দিতে বা বদলাতে পারে না, IMEI-এর দাম বদলাতে পারে না, কিছু মুছতে পারে না।
  - SR-এর বিক্রিতে Due Limit পার হলে সেভ হয় না (Admin/Manager-কে আগের মতো সতর্ক করে, চাইলে সেভ করতে পারে)।
- **খোলা সিদ্ধান্তে যা ধরে নেওয়া হয়েছে** (বদলাতে চাইলে বলুন): একজন কাস্টমার একজন SR-এর; SR নিজে নতুন কাস্টমার যোগ করতে পারে (নিজের নামে); SR-এর বিক্রিতে অনুমোদন লাগে না; Due Limit Admin ও Manager দুজনেই বদলাতে পারে; Manager Expense মুছতে পারে না (আগের মতো)।
- **জানা সীমা:** SR প্রোডাক্টের DP (কেনা দাম) এখনো দেখতে পায়, কারণ বিক্রির ফর্মে প্রোডাক্টের তথ্য লাগে।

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
