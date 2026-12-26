---
name: backup-recovery
description: Use when ترحيل قاعدة أو اختبار استعادة in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# backup-recovery
Status: candidate — not enabled in the production runtime.

## مرجع
OMEGA + PostgreSQL. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
خطة الاستعادة، زمن وحجم ونسخة مصرح بها، RPO/RTO.

## التنفيذ
تحقق scope وتشفير النسخة؛ لا تحذف backups؛ اختبر restore في clone؛ طابق row counts/checksums والقيود؛ سجل rollback واختبر نقطة توقف.

## المخرجات المثبتة
restore proof، checksums، زمن، unknowns. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
نسخة تالفة؛ انقطاع؛ شروط مخطط غير متطابقة.

## شرط التوقف
استعادة غير مثبتة أو قاعدة الإنتاج ضمن الاختبار، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
