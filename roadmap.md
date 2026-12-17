# خارطة العمل — إكمال موقع صيدلية المصلي

## مراجعة الأصناف بمرجع النهدي — 17 ديسمبر 2026
- [x] إعداد مهارة مراجعة تبدأ بمرشحي OTC وتفصل المطابقة عن اعتماد الصرف.
- [ ] تغيير قيود الوصفة: ينتظر اعتمادًا صيدلانيًا محددًا لكل صنف ودليل الصرف المحلي؛ اعتماد المهارة لا يجيز تغيير البيانات.

## فتح الاستفسار ومراجعة الوكلاء — 16 ديسمبر 2026
- [x] إظهار استفسار واتساب باسم الصنف للزائر حتى مع بقاء تنبيه الوصفة؛ لا شراء مباشر ولا رفع لقيود الصرف.
- [x] اختبار المتجر والرئيسية وصفحة المنتج على الهاتف والحاسوب، والتحقق من تحويل غير المسجّل عن صفحة الوكلاء.
- [x] مراجعة وكلاء الذكاء الصناعي وحدود الصلاحيات والموافقة البشرية دون تشغيل مدفوع؛ وُثّق أن صلاحيات سجل الأدوات ليست بوابة عامة، وأن طلب الموافقة يأتي بعد تشغيل الأدوات في هذا المسار.

## مراجعة الأمان المحددة — ديسمبر 2026
- [x] إصلاح 57 مشكلة كود محددة، مع 635 اختبارًا ناجحًا ومعاينة سليمة وتجربة متجر ومنتج دون أخطاء.
- [ ] 47 ملاحظة SQL/RLS محددة: متوقفة حتى يتاح اتصال تعديل آمن بالقاعدة المعتمدة؛ الأدوات الحالية متصلة بالقاعدة القديمة ولا يجوز تعديلها.
- [x] تحديث حالات 57 مشكلة كود مصلحة فقط؛ بقيت 47 ملاحظة قاعدة بيانات دون تعليم أو تجاهل.
- [x] تصحيح أخطاء تعريفات الاستيراد والإعدادات التي تمنع المعاينة والتحقق منها دون تغييرات بيانات.

## Connection/boot repair — owner review, no deployment
- [ ] Pin the existing selected public connection for SSR, browser, CSP and MCP.
- [ ] Validate hydration, catalog, product and auth connectivity without writes.
- [ ] Report secure credential and checkout blockers; do not migrate or deploy.

## مكتمل
- [x] إعادة تشغيل قاعدة بيانات الموقع (كانت متوقفة)
- [x] فحص أمان قاعدة البيانات — لا توجد ملاحظات
- [x] إصلاح اختبارات الصلاحيات (280/280 ناجحة)
- [x] صفحة السياسات والترخيص `/policies` + رابط في التذييل
- [x] اسم الصيدلي المسؤول منشور في صفحة السياسات
- [x] إزالة أرقام الحسابات التجريبية من طرق الدفع
- [x] أداة تشغيل مزامنة مخزون الصيدلية بضغطة واحدة + دليل عربي
- [x] فحص العرض على شاشة 320px — لا يوجد خروج عن حدود الشاشة

## قيد الانتظار من المالك
- [x] رقم الترخيص والجهة
- [ ] تاريخ سريان الترخيص
- [ ] حساب أوراكل قراءة-فقط بكلمة مرور قوية + أسماء الجداول
- [ ] تصحيح سجلات DNS لنطاق www.muslly.com
- [ ] بحث صور جوجل مرفوض من جوجل (400) — الرفع اليدوي يعمل من /admin
- [ ] مفتاح ربط المزامنة (ORACLE_SYNC_HMAC_SECRET) من المالك

## مكتمل (1 أكتوبر)
- [x] صفحة /admin: إضافة/تعديل/حذف أدوية + كميات وأسعار وصور
- [x] مستقبِل مزامنة أوراكل على الموقع (كل ساعة من جهاز الصيدلية)
- [x] إصلاح الدفع: مناطق الشحن، تنفيذ الطلب، السعر، صفحة تفاصيل الطلب
- [x] اختبار كامل: الكريمي + رفع الإيصال + تأكيد الطلب

## التالي بعد توفر ما سبق
- [ ] مزامنة المخزون والأسعار من نظام الصيدلية
- [ ] صور المنتجات المطابقة
- [ ] إكمال دورة الوصفة وإعادة الصرف
- [ ] تتبع التوصيل وإثبات التسليم

## Storefront images (owner, 2026-12-16)
- [x] Section illustrations shown in place of the grey placeholder (AI-generated, labelled as illustrative).
- [ ] Per-product images: AI-generated and web-found candidates enter as pending media; a product photo shows publicly only after approval. Storage place created in the approved database (private, 5 MB, JPEG/PNG/WebP); waits on the owner running the image tool signed in and approving results.

## Periodic site check (owner, 2026-12-17)
- [x] Full site check every 12 hours with a Control Tower page and a repair skill; first run recorded.
- [ ] Scheduled runs reach the live site only after the next publish (the live site does not have the check address yet).
- [ ] About 40 older scheduled jobs call addresses that no longer exist (most calls fail); waits on the owner's decision to stop them.
