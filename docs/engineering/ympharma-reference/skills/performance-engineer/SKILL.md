---
name: performance-engineer
description: Use when بطء جهاز أو تقرير أو واجهة أو PWA in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# performance-engineer
Status: candidate — not enabled in the production runtime.

## مرجع
OMEGA + Playwright + k6. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
خط أساس، budget، workload ممثل، جهاز/شبكة مستهدفان.

## التنفيذ
قِس قبل التعديل؛ حدد عنق الزجاجة؛ قلل queries، pagination، index بعد EXPLAIN؛ خفف motion؛ قيّم low-end وإعادة الاستخدام.

## المخرجات المثبتة
before/after p50/p95/resource وقيود. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
شبكة بطيئة؛ reduced-motion؛ نتائج كبيرة؛ نفاد ذاكرة.

## شرط التوقف
لا مقارنة عادلة أو اختبار قد يؤثر على الإنتاج، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
