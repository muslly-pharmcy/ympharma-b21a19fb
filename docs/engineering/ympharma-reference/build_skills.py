from pathlib import Path
import json
base=Path(__file__).parent
rows=[
("accounting-engine","تصميم أو تصحيح ترحيل مستندات مالية","ERPNext + GnuCash","نوع المستند، سياسة الحسابات، العملة والفترة، معرّف المصدر والطلب","اكتشف دالة الترحيل الموجودة؛ اشتق القيد المتوقع من الواقعة مستقلاً؛ تحقق من التوازن والفترة والعملة؛ نفذ ذرياً في اختبار؛ افصل الدفع عن الإيراد؛ اختبر إعادة الطلب والعكس.","القيد الأصلي والمتوقع، source_id، عدد الأسطر وإجمالي الطرفين","قيد غير متوازن؛ عملة غير معروفة؛ طلب مُعاد بمحتوى مختلف؛ فترة مغلقة","القيد غير متوازن أو لا يوجد عقد حسابات"),
("financial-auditor","اختلاف الأرصدة أو دفتر الأستاذ والقوائم","ERPNext + GnuCash","قائمة الحسابات، دفتر مرحل، فترات، أرصدة افتتاحية، مصدر قابل للقراءة","طابق الفاتورة مع دفتر الأستاذ والدفعات؛ احسب افتتاح/حركة/إقفال؛ راجع الرصيد الطبيعي والفروق؛ قارن ميزان المراجعة والقوائم؛ اصدر كشف فروق دون تعديل.","Audit trail، فرق لكل حساب، وصف مصدر وفترة","دفعة جزئية؛ قيد عكسي؛ فروق تقريب؛ فقدان مصدر","مصدر ناقص أو أرصدة غير متوازنة"),
("inventory-auditor","اختلاف مخزون أو تكلفة أو دفعة","ERPNext + Dolibarr","SKU ودفعة ووحدة ومكان ومصدر حركة وتكلفة معتمدة","افصل الأرصدة الفعلية والحجوزات؛ طابق حركة/دفعة/أستاذ؛ تحقق تواريخ الانتهاء وFEFO دون خلط التقويم؛ راجع المرتجع والتحويل والجرد؛ اختبر سباق الخصم.","فرق كمية وقيمة لكل lot، مطابقة ledger","منتهي/محجور؛ reserved؛ خصم متزامن؛ عبوة مختلفة","رصيد غير مثبت أو تكلفة غير معتمدة"),
("database-architect","تغيير المخطط أو تصميم RPC/RLS","ERPNext + Odoo + PostgreSQL","مخطط فعلي، سياسات، مفاتيح، دوال، فهرسة ومصدر الحقيقة","افهرس الموجود؛ طابق أنواع ومفاتيح؛ افحص auth وRLS؛ صمم أقل migration قابلة للعكس؛ اختبر FK المركبة وعزل الفرع؛ راجع EXPLAIN على بيانات اختبار.","ERD، migration draft، inverse، native test receipts","cross-tenant، branch mismatch، invalid FK، concurrency","القاعدة المستهدفة غير مؤكدة أو النسخة غير قابلة للاستعادة"),
("invoice-designer","إضافة أو تصحيح قالب فاتورة أو سند","Odoo + Akaunting + مرجع ISS","document_kind، schema العرض، نموذج أصلي مصرح، سياسة اللغة والهوية","اكتشف القالب الحالي؛ اربط النوع والنسخة؛ احسب الخادم؛ أنشئ PDF/CSV/XLSX من نفس نموذج البيانات؛ راجع RTL/LTR وأرقام المستند والQR؛ اختبر الطباعة المحاكية.","لقطة/ملف اختبار وبصمة القالب ومطابقة الحقول","مستند خاطئ؛ سطر طويل؛ متعدد الصفحات؛ انعدام سعر؛ QR خاص","الحقول أو الحسابات أو القالب غير موثقة"),
("financial-reports","إنشاء أو مراجعة تقرير محاسبي","ERPNext + GnuCash + Akaunting","نوع التقرير، فترة، فلاتر، نطاق دور، ledger snapshot","ابحث عن تقرير مكافئ؛ اربط مصدر posted؛ احسب مستقل؛ عاين pagination والتصدير؛ فرق 0 عن not_available؛ اختبر الفروع والفترات والتواريخ.","تقرير وفلاتر موثقة وexact expected/actual","الفترة الفارغة؛ الصفر والفشل؛ فرع آخر؛ مورد متعدد","مصدر غير موثوق أو التصدير لا يطابق البيانات"),
("erp-integration","ربط المتجر والدليل والمخزون والحسابات","ERPNext + Odoo + Dolibarr","معرفات الأطراف والمنتج، مصدر الحقيقة، schema/event contract","اقرأ التعريفات؛ لا تدمج بالاسم؛ صمم event+outbox بمفتاح فريد؛ تحقق اتجاه المزامنة؛ اختبر retries والرفض وrollback؛ احفظ reconcile.","contract/version, event receipts, اختلافات","إعادة webhook؛ انقطاع بعد الالتزام؛ مثيل صنف غامض؛ حدث قديم","المصدر غير مصرح أو المطابقة غير مؤكدة"),
("security-auditor","صلاحيات أو بيانات مرضى أو أسرار أو وكيل","Odoo + PostgreSQL + OMEGA","هوية actor، النطاق، سياسة الأدوار، endpoints، قائمة أسرار غير مقروءة","اعزل role/tenant/branch؛ افحص service-role ومخرجات log؛ راجع أذونات المورد؛ اختبر رفض سلبي وإعادة المصادقة؛ حدد الثغرات بلا استغلال إنتاج.","مصفوفة الأدوار ورفض مؤكد وتقرير مختصر","حساب موقوف؛ فرع آخر؛ role escalation؛ stale session","عدم وجود عزل أو تسرب أسرار/مرضى"),
("automated-testing","وظيفة جديدة أو إصلاح أو ادعاء جاهزية","OMEGA + Vitest + pgTAP + Playwright","معيار قبول، commit/schema، fixture synthetic، نطاق اختبار","ابدأ بمثال فشل؛ اختبار صغير ثم native DB ثم E2E؛ اختبر الفشل/retry/race؛ فهرس evidence؛ عد حالات فريدة ولا تعد skipped/retry نجاحاً.","passing/failing/skipped and exact SHA، logs sanitized","اختبار متخطى؛ حساب مكرر؛ نقص suite؛ فشل شبكة","لا تقرير اختبار قابل للتحقق أو اختلاط الإنتاج"),
("backup-recovery","ترحيل قاعدة أو اختبار استعادة","OMEGA + PostgreSQL","خطة الاستعادة، زمن وحجم ونسخة مصرح بها، RPO/RTO","تحقق scope وتشفير النسخة؛ لا تحذف backups؛ اختبر restore في clone؛ طابق row counts/checksums والقيود؛ سجل rollback واختبر نقطة توقف.","restore proof، checksums، زمن، unknowns","نسخة تالفة؛ انقطاع؛ شروط مخطط غير متطابقة","استعادة غير مثبتة أو قاعدة الإنتاج ضمن الاختبار"),
("performance-engineer","بطء جهاز أو تقرير أو واجهة أو PWA","OMEGA + Playwright + k6","خط أساس، budget، workload ممثل، جهاز/شبكة مستهدفان","قِس قبل التعديل؛ حدد عنق الزجاجة؛ قلل queries، pagination، index بعد EXPLAIN؛ خفف motion؛ قيّم low-end وإعادة الاستخدام.","before/after p50/p95/resource وقيود","شبكة بطيئة؛ reduced-motion؛ نتائج كبيرة؛ نفاد ذاكرة","لا مقارنة عادلة أو اختبار قد يؤثر على الإنتاج"),
("independent-reviewer","مرشح دمج أو نشر أو مهارة جديدة","OMEGA + جميع المراجع","SHA الدقيق، فرق التغيير، قبول، نتائج ذات مصدر","راجع بدون تنفيذ تغيير؛ أعد إنتاج حالات خطرة؛ تحقق صلاحيات وحسابات ونسخ؛ لا تعتمد نجاح منقول؛ verdict PASS/HOLD/BLOCK محدود.","verdict + الأدلة + المخاطر + حدود المراجعة","SHA تغير؛ اختبار قديم؛ تقرير بلا مصدر؛ conflict","غموض SHA أو مخاطر إنتاجية غير معزولة"),
("insurance-claims-engine","فاتورة تأمين أو مطالبة/تسوية/مرتجع","ERPNext concepts + ISS reference","العقد والدرجة وسريانها وسقف وبند، الأصل وتخصيص الدفع، وثيقة مراجعة","احسب التحمل والخصم وحصة الطرف وفق العقد؛ تحقق مجموع المكونات؛ لا تحسب النسبة من الاسم؛ اربط المطالبة بسطر المصدر؛ عكس جزئي بنفس أصل الحساب؛ راجع صيدلي/محاسب.","breakdown وclaims ledger وقيود متوازنة","عقد منتهٍ؛ رفض جزئي؛ سقف؛ استرجاع بعد الدفع","العقد أو هوية البند غير مثبتة"),
("report-template-registry","اختيار قالب تلقائي حسب المستند","Odoo + ISS reference","نوع المستند الفعلي، نسخة schema، قائمة 112 قوالب","افهرس قوالب موجودة؛ جدول mapping وحيد بنطاق اللغة؛ تحقق تطابق الحقول والمعادلات؛ اختبر تصدير وطباعة؛ لا تنشئ قالباً لتغيير عنوان فقط.","registry IDs، render evidence، fingerprint","coverage صفر أو قالب مفقود؛ schema drift؛ binding mismatch","لا mapping موثوق أو القالب غير مجاز"),
("engineering-guard","بدء مهمة أو استعادة أو منع تكرار عمل الوكلاء","OMEGA V500","هوية المشروع، task_id، هدف القبول، source revision وregistry","استرجع الذاكرة؛ ابحث code symbols/AST/hash/contracts؛ احجز المهمة ذرياً مع fence/lease؛ نفذ isolated؛ سجل evidence SHA؛ لا تحمي completion دون اختبار ومراجع مستقل؛ افتح regression بسبب مثبت فقط.","task state + evidence + lock receipt + source hash","عاملان متزامنان؛ lease قديمة؛ evidence غير مطابق؛ تعديل بعد الإنجاز","مشروع/مستودع غير معروف، conflict أو proof غير صالح"),
("skill-creator-governed","فجوة مهارة مثبتة أو خطأ متكرر","OMEGA + skill authoring TDD","نتيجة فشل من عقد معروف، سجل مهارات موجودة، صلاحيات ومعايير","افحص reusable skill أولاً؛ صمم مسودة محددة بقواعد قابلة للقياس؛ اختبار baseline وخطأ؛ اختبار جديد؛ مراجع مستقل؛ تسجيل نسخة مع إبطال آمن؛ لا تثبت تلقائياً في الإنتاج.","draft SKILL.md + cases + result + reviewer + status","مهارة مكررة؛ raw injection؛ نقص مراجعة؛ صلاحية غير مطلوبة","لا فجوة مثبتة أو اختبارات ناقصة")
]
registry=[]
for name,trigger,reference,inputs,flow,evidence,cases,hold in rows:
    d=base/'skills'/name;d.mkdir(parents=True,exist_ok=True)
    skill=f"""---
name: {name}
description: Use when {trigger} in YmPharma ERP or OMEGA; inspect the existing implementation first.
---
# {name}
Status: candidate — not enabled in the production runtime.

## مرجع
{reference}. راجع REFERENCE_AR.md ومصدره الأصلي عند استعمال نمط جديد. لا تنسخ كوداً من مشروع خارجي قبل تدقيق الترخيص.

## المدخلات الإلزامية
{inputs}.

## التنفيذ
{flow}

## المخرجات المثبتة
{evidence}. أرفق source SHA، expected/actual، status (pass/failed/held/not_tested) ومدى الاختبار.

## حالات الاختبار الإلزامية
{cases}.

## شرط التوقف
{hold}، أو فقد الصلاحية أو عدم تحقق بيئة الاختبار. لا تعديل إنتاجي أو حذف أو تغيير صلاحيات أو نشر أو إرسال تلقائي. فرع QA منفصل ومراجعة مستقلة، حفظ الأصل وخطة الاستعادة.

## بوابة الاعتماد
راجع المهارات المسجلة فعلياً؛ لا تنشئ نسخة إذا تحقق السلوك في مهارة قائمة. اختبار السيناريوهات على كود المشروع الفعلي، ثم مراجع مستقل. هذه المسودة لا تمنح أي صلاحية تنفيذ.
"""
    (d/'SKILL.md').write_text(skill,encoding='utf-8')
    registry.append({"id":name,"trigger":trigger,"reference":reference,"inputs":inputs,"workflow":flow,"evidence":evidence,"cases":cases,"hold":hold,"status":"candidate_requires_project_review","file":f"skills/{name}/SKILL.md","production_permissions":[]})
(base/'skill-registry.json').write_text(json.dumps({"schema":1,"system":"YmPharma ERP + OMEGA Engineering Guard","status":"reference_only","skills":registry},ensure_ascii=False,indent=2)+'\n')
