---
name: report-template-registry
description: Use when اختيار قالب تلقائي حسب المستند in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# report-template-registry
Status: candidate — not enabled in the production runtime.

## مرجع
Odoo + ISS reference. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
نوع المستند الفعلي، نسخة schema، قائمة 112 قوالب.

## التنفيذ
افهرس قوالب موجودة؛ جدول mapping وحيد بنطاق اللغة؛ تحقق تطابق الحقول والمعادلات؛ اختبر تصدير وطباعة؛ لا تنشئ قالباً لتغيير عنوان فقط.

## المخرجات المثبتة
registry IDs، render evidence، fingerprint. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
coverage صفر أو قالب مفقود؛ schema drift؛ binding mismatch.

## شرط التوقف
لا mapping موثوق أو القالب غير مجاز، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
