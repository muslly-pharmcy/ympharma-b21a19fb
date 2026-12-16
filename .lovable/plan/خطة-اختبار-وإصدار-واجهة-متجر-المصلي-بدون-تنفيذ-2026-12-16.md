# خطة اختبار وإصدار — واجهة متجر المصلي (بدون تنفيذ)

## الحالة المثبتة
المرجع: `96f1594c975002682f3542a345864bf5707b7477` (تم التحقق أنه رأس المشروع). الفرع المحلي `08b0daa5…` غير موجود في هذا المستودع، فالمقارنة وظيفية فقط.

| الملف | المسؤول | الوظيفة |
| --- | --- | --- |
| `src/routes/women-care.tsx` | `WomenCarePage`، `COPY`، `validateSearch` | صفحة عربية/إنجليزية (`?lang=en`)، ثلاثة أقسام، بلا أسعار |
| `src/routes/shop.tsx` | `ShopPage`، `ProductCard` | رابط قسم العناية، بحث عربي/إنجليزي، «اسأل عن التوفر» |
| `src/components/store/GuestQuoteCart.tsx` | `GuestQuoteCart` | سلة الزائر وزر الاستفسار بأسماء الأصناف فقط |
| `src/lib/guest-inquiry.ts` | `cleanInquiryName`، `buildGuestInquiryText`، `guestInquiryUrl`، `VERIFIED_BRANCH_INBOXES` | بناء مسودة واتساب للرقم المنشور |
| `src/lib/public-catalog-search.ts` | `publicCatalogSearchTerms` | بدائل إملائية (ة/ه، الهمزات، الأرقام) |
| `tests/storefront-guest-inquiry.test.ts` | 10 اختبارات | المسودة، الأسطح العامة، البحث |

خارج واجهة العميل: إضافة سطرين إلى `AGENTS.md`، ونقل `requireModulePatientAdmin` إلى `src/lib/module-patient-access.server.ts` (أصلح عطل تحميل المعاينة؛ القاعدة لم تتغير واختبارها ناجح). لا يُقترح تعديلهما.

## الفجوة الوظيفية
المسار الحالي: `/women-care` ← `/shop` ← صفحة المنتج ← «أضف لقائمة التأكيد» ← `/cart` ← واتساب. أي أن السلة إجبارية قبل الاستفسار. بطاقة المنتج في المتجر لا تحمل زر استفسار مباشر.

## الخطوات
1. **diff صغير في `src/routes/shop.tsx` فقط** (بلا مكتبات): تحويل غلاف `ProductCard` من `<Link>` إلى `<article>` يحوي الرابط وزرًا شقيقًا (لا رابط داخل رابط)، للأصناف غير الموصوفة فقط:
```diff
+import { guestInquiryUrl } from '@/lib/guest-inquiry'
 function ProductCard({ product }) {
   return (
-    <Link to="/product/$productId" params={…} className="group flex flex-col …">
+    <article className="group flex flex-col …">
+      <Link to="/product/$productId" params={…} className="flex flex-1 flex-col">
        …المحتوى الحالي دون تغيير…
-    </Link>
+      </Link>
+      {product.requires_prescription === false && (
+        <a href={guestInquiryUrl([product.name_ar])} target="_blank"
+           rel="noopener noreferrer"
+           aria-label={'اسألي عن توفر ' + product.name_ar}
+           className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-3 text-sm font-bold text-white focus-visible:outline-2">
+          اسألي عن التوفر على واتساب
+        </a>
+      )}
+    </article>
```
2. **اختبار انحدار** في `tests/storefront-guest-inquiry.test.ts`: المتجر يستعمل `guestInquiryUrl([product.name_ar])`، ولا يحوي `/checkout` ولا حقل سعر.
3. **اختبار Playwright جديد** `e2e/guest-inquiry.e2e.ts` بكتالوج وهمي (اعتراض استجابة قائمة المنتجات)، واعتراض `wa.me` دون فتحه.
4. **تشغيل البوابات** ثم تسجيل النتائج ورقم الالتزام.
5. **فحص النماذج عبر الخادم** على بيئة غير حية بعد الترحيل `0015_route_storefront_intake_through_server`.
6. **مراجعة أمنية وخطة تراجع**، ثم طلب تصريح النشر.
7. **بعد نشر مصرّح به فقط**: طلب GET للصفحة العامة.

## معايير القبول
- lint و typecheck و build و`vitest` الكامل: نجاح بلا تعطيل أي قاعدة.
- Playwright (ضيف، 390 و1280، RTL وLTR، لوحة المفاتيح): من `/women-care` إلى المتجر، زر الاستفسار ظاهر باسم المنتج، الرابط `https://wa.me/967782878280?text=…` يحوي الاسم فقط، لا سعر، لا مرور بالسلة، لا طلب شبكة إلى واتساب، لا زر للأصناف الموصوفة.
- النماذج (وصفة، إعادة صرف، باقات، أحداث المساعد): الإرسال عبر الخادم ينجح، والإدراج المباشر من المتصفح مرفوض، ببيانات اختبار غير حقيقية.
- الإدارة: `/checkout` و`/orders` ومسارات الموظفين تحوّل الزائر لتسجيل الدخول.
- الفحص الأمني: لا نتائج جديدة؛ لا تُعلَّم أي نتيجة كمُصلحة دون دليل.
- التراجع: الرجوع إلى `96f1594c` ثم `f68c9c13`؛ لا ترحيل قاعدة مرتبط بهذا التغيير.
- بعد النشر: GET `https://muslly.com/women-care` يعيد 200 ويحوي «البشرة والشعر» ولا يحوي أسعارًا.

## الفصل بين المعاينة والنشر
نجاح المعاينة يُسجَّل منفصلًا. النشر يحتاج تصريحًا صريحًا والتزامًا مطابقًا مختبَرًا. غير منفَّذ حتى الآن (NOT RUN): lint، Playwright e2e، فحص النماذج بعد 0015، فرق الإعدادات.

## خارج النطاق
قواعد البيانات، الدفع #116، الصلاحيات، بيانات الأعمال، ERP، القاعدة الخارجية، شراء الرصيد، تعطيل بوابات النشر.
