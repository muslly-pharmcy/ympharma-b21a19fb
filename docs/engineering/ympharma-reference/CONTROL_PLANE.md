# OMEGA Engineering Guard — عقد التنفيذ داخل منظومة المصلي الواحدة

## القرار
ليس تطبيق ERP آخر. تبقى نواة YmPharma الحالية صاحبة العمليات المالية؛ موقع المصلي واجهة العميل، ودليل الدواء مرجع هوية، وOMEGA منظم التطوير. لا نفترض موقع مستودع OMEGA الأصلي؛ نربط هذه الحزمة بالمصدر المعتمد بعد جرده. فرع GitHub المرجعي ليس إصداراً منشوراً.

## خريطة وظائف OMEGA المقترحة
| المحرك | الدليل المطلوب قبل الاعتماد |
|---|---|
| Code Fingerprinting | بصمة SHA-256 لملف ورمز من source SHA مع path |
| AST Analyzer | parser بحسب لغة الملف واستخراج توقيع/نطاق وأثر؛ لا AST لنص مجهول |
| Semantic Deduplication | مرشحات مشابهة، لا دمج تلقائي؛ contract+behavior |
| Function Registry | معرف مؤهل، مدخلات ومخرجات، مالك، نطاق، side effects |
| API Registry | مسار وطريقة وصلاحية وإصدار |
| Schema Registry | actual DB metadata، owner، FK/RLS/migrations |
| UI Registry | route/component/token/a11y/e2e |
| Report Registry | document kind + source + schema + قالب |
| Task Registry | project/task key + scope + acceptance hash |
| Knowledge Graph | تبعيات موثقة، incremental، تغطية معلنة |
| Impact Analyzer | call graph/schema/contracts/tests + unknowns |
| Completion Guard | evidence، SHA، reviewer، حالة protected |
| Checkpoint Engine | checkpoint immutable، استئناف لا تكرار |
| Idempotency Engine | unique scope، hash، committed receipt |
| Distributed Lock | lease + fencing + compare-and-swap |
| State Machine | transitions مع actor/proof/reason |
| Regression Engine | اختبارات معيد إنتاج الخلل ونسخة دليل |
| Evidence Vault | sanitized artifact + SHA + provenance + retention |
| Version Controller | Git commit/tree، staging، protected release |
| Recovery Engine | restore rehearsal + rollback |
| Token Optimizer | ميزانية سياق واسترجاع metadata محدد |
| Incremental Indexer | تغير البصمات فقط مع invalidation للتبعيات |
| Security Guard | deny-by-default، عدم تمرير secrets/PHI |
| Accounting Guard | double-entry، idempotency، period locking |
| Independent Reviewer | فصل الهوية والإثبات بين العامل والمراجع |
| Skill Registry | dedup skills، version وapproval state |
| Decision Registry | ADR: قرار، بدائل، حدود، سبب ومصدر |
| Integration Guard | schema/event contracts، reconciliation، outbox |

هذه 28 وظيفة تنظيمية كما وردت في المواصفة، ليست 28 محركاً تم تثبيته. بدلاً من بناء 28 خدمة مستقلة، توحّد الوظائف في 7 وحدات قابلة للفصل: registry/index، memory/evidence، orchestration، quality/accounting/security، integration، recovery/performance، dashboard. يبدأ العمل من الموجود فعلياً.

## نموذج أولي قابل للتشغيل
`python -m unittest discover -s tests -v` من جذر الحزمة. لا يحتاج اتصالاً. يستخدم عقود Decimal ونموذج SQLite اصطناعياً، لا PostgreSQL الإنتاج. الاختبارات تغطي قيداً متوازناً، أمثلة تأمين وصندوق، رفض فرق المبلغ، سجل مهام فريد، تعارض طلب، حجز بين 8 عمال، انتهاء lease، fencing، رفض إثبات قديم أو اختبار متخطى، ومنع إعادة المطالبة بالمهمة المكتملة. إثبات المراجع في النموذج **بنية إيصال فقط**، ليس تحققاً من هوية مراجع حقيقي. لا نمثل آلة حالات كل النظام ولا نحاكي اختبارات 100,000 الحقيقية.

## سياسة الحماية من العمل المكرر
- قبل تعديل كود، اقرأ source/revision والنطاق وحدد إذا كانت المهمة مكتملة أو موجودة جزئياً. لا تعالج التطابق الدلالي كأنه خطأ مؤكد.
- الحجز يجب أن يكون ذرّياً. فشل الحجز يعني توقف ذلك العامل، وليس إعادة العمل بمفتاح جديد. lease المنتهي يسمح لعامل جديد بفence أعلى؛ كتابة العامل القديم ترفض. نموذج الاختبار يستخدم قفل SQLite للتحقق المحلي فقط، ثم يلزم اختبار PostgreSQL متعدد الاتصالات في مخطط معزول.
- حالة الإنجاز تربط معايير القبول والنسخة والإثبات. لا حماية مبنية على ملخص محادثة أو واجهة. إعادة الفتح فقط بخلل مقاس أو متطلب أو أمن أو تحسن قابل للقياس، مع قرار محفوظ.
- على قاعدة البيانات السحابية الفعلية افحص الموجودة أولاً؛ لا تضف الجداول المقترحة إلى الإنتاج الآن. سجلات الاختبار لا تحتوي مرضى/أسعاراً سرية/مفاتيح. نجاح اختبارات النموذج لا يساوي ضمان تشغيل OMEGA الحقيقي.
- طالب العمل له حق رؤية proof status وblocked reason وعدد الحالات المميزة. الوكيل لا يراجع نفسه؛ لا ينتج Skill Creator تعليمات ذات صلاحية أعلى من صلاحية المهمة.

## خارطة الدمج الفعلي
1. اكشف الفرع/المسار المعتمد لـ OMEGA والنسخة الفعلية لـ YmPharma. اربط الـ 16 مرشحاً بالمهارات المتوفرة، تفادي التسجيل المكرر.
2. خريطة مصدر واقعية للرموز والـ 112 تقريراً/أنواع المستند، والاختبارات السابقة دون إعادة العد.
3. ترحيل/مواءمة سجل الحجز والدليل على staging بعد موافقة مستقلة، اختبار native races واستكمال من checkpoint. لا ادعاء أن قاعدة البيانات تم توحيدها.
4. اربط مسار التطوير بـ GitHub checks وPhoenix/Titanos المعزولين؛ skill drafts مراجعة أولاً. اختبر حالات الادعاء المزيف، تكرار العملية واختلاف الفرع.
5. أعد اختبار العمليات المحاسبية والمخزنية والتأمينية الفعلية الموثقة، لا مجرد نموذج، واختبر الاستعادة والواجهة والأدوار.
6. عند اكتمال بوابات القبول، جهز إصداراً واحداً قابلاً للتراجع للمستخدم، ولا تنشر أو تنقل الاستضافة خلال هذه الحزمة.
