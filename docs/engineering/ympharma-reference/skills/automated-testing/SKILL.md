---
name: automated-testing
description: Use when وظيفة جديدة أو إصلاح أو ادعاء جاهزية in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# automated-testing
Status: candidate — not enabled in the production runtime.

## مرجع
OMEGA + Vitest + pgTAP + Playwright. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
معيار قبول، commit/schema، fixture synthetic، نطاق اختبار.

## التنفيذ
ابدأ بمثال فشل؛ اختبار صغير ثم native DB ثم E2E؛ اختبر الفشل/retry/race؛ فهرس evidence؛ عد حالات فريدة ولا تعد skipped/retry نجاحاً.

## المخرجات المثبتة
passing/failing/skipped and exact SHA، logs sanitized. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
اختبار متخطى؛ حساب مكرر؛ نقص suite؛ فشل شبكة.

## شرط التوقف
لا تقرير اختبار قابل للتحقق أو اختلاط الإنتاج، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
