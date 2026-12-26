---
name: database-architect
description: Use when تغيير المخطط أو تصميم RPC/RLS in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# database-architect
Status: candidate — not enabled in the production runtime.

## مرجع
ERPNext + Odoo + PostgreSQL. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
مخطط فعلي، سياسات، مفاتيح، دوال، فهرسة ومصدر الحقيقة.

## التنفيذ
افهرس الموجود؛ طابق أنواع ومفاتيح؛ افحص auth وRLS؛ صمم أقل migration قابلة للعكس؛ اختبر FK المركبة وعزل الفرع؛ راجع EXPLAIN على بيانات اختبار.

## المخرجات المثبتة
ERD، migration draft، inverse، native test receipts. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
cross-tenant، branch mismatch، invalid FK، concurrency.

## شرط التوقف
القاعدة المستهدفة غير مؤكدة أو النسخة غير قابلة للاستعادة، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
