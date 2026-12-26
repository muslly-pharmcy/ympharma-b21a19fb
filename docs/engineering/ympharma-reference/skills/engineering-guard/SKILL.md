---
name: engineering-guard
description: Use when بدء مهمة أو استعادة أو منع تكرار عمل الوكلاء in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# engineering-guard
Status: candidate — not enabled in the production runtime.

## مرجع
OMEGA V500. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
هوية المشروع، task_id، هدف القبول، source revision وregistry.

## التنفيذ
استرجع الذاكرة؛ ابحث code symbols/AST/hash/contracts؛ احجز المهمة ذرياً مع fence/lease؛ نفذ isolated؛ سجل evidence SHA؛ لا تحمي completion دون اختبار ومراجع مستقل؛ افتح regression بسبب مثبت فقط.

## المخرجات المثبتة
task state + evidence + lock receipt + source hash. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
عاملان متزامنان؛ lease قديمة؛ evidence غير مطابق؛ تعديل بعد الإنجاز.

## شرط التوقف
مشروع/مستودع غير معروف، conflict أو proof غير صالح، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
