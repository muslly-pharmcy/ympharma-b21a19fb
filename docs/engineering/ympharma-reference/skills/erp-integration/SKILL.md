---
name: erp-integration
description: Use when ربط المتجر والدليل والمخزون والحسابات in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# erp-integration
Status: candidate — not enabled in the production runtime.

## مرجع
ERPNext + Odoo + Dolibarr. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
معرفات الأطراف والمنتج، مصدر الحقيقة، schema/event contract.

## التنفيذ
اقرأ التعريفات؛ لا تدمج بالاسم؛ صمم event+outbox بمفتاح فريد؛ تحقق اتجاه المزامنة؛ اختبر retries والرفض وrollback؛ احفظ reconcile.

## المخرجات المثبتة
contract/version, event receipts, اختلافات. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
إعادة webhook؛ انقطاع بعد الالتزام؛ مثيل صنف غامض؛ حدث قديم.

## شرط التوقف
المصدر غير مصرح أو المطابقة غير مؤكدة، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
