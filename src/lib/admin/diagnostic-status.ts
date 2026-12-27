export type DiagnosticPhaseId = 'kernel'|'connectivity'|'schema'|'indexes'|'rls'|'storage'|'fefo'|'ai'|'auth'|'performance'|'golden'
export type DiagnosticStatus = {
  id: DiagnosticPhaseId
  status: 'not_tested'|'verified'
  title: string
  message: string
}
const PHASES: Record<DiagnosticPhaseId,{title:string;message:string}> = {
  kernel: {title:'النواة والبيئة',message:'يحتاج التحقق من إعدادات النشر في بيئة معزولة، دون كشف إعدادات المزوّد.'},
  connectivity:{title:'الاتصال',message:'يحتاج اختبار اتصال محدد النطاق دون قراءة بيانات منشآت أخرى.'},
  schema:{title:'سلامة الجداول',message:'يحتاج مقارنة المخطط الفعلي بالترحيلات المعتمدة؛ لا تُنشأ أوامر SQL من رسائل الخطأ.'},
  indexes:{title:'الفهارس',message:'لم يُختبر الفهرس من مصدر موثوق؛ غياب نتيجة الاستعلام لا يثبت غياب الفهرس.'},
  rls:{title:'عزل المنشآت والصلاحيات',message:'لا يُستخدم حساب الخدمة لإثبات عزل المستخدمين. اختبارات القراءة والكتابة تكون على سجلات اختبار معزولة.'},
  storage:{title:'التخزين',message:'اختبار رفع وتنزيل وحذف الملفات يتطلب حاوية اختبار معزولة.'},
  fefo:{title:'المخزون وFEFO',message:'لا يُنشئ الفحص طلبًا ولا يخصم المخزون. يلزم اختبار معزول للعمليات.'},
  ai:{title:'محرك الذكاء الاصطناعي',message:'تسجيل الوكيل لا يثبت جاهزيته. يلزم اختبار الصلاحيات والمزوّد في بيئة معزولة، دون إنشاء عضوية أو استدعاء نموذج حي.'},
  auth:{title:'صلاحية المشرف',message:'تم التحقق من صلاحية المشرف الحالي فقط؛ لا يثبت ذلك عزل بقية البيانات.'},
  performance:{title:'الأداء',message:'لم تُقَس الاستجابة من مصدر محدد النطاق؛ فشل الاستعلام لا يُحسب نجاحًا.'},
  golden:{title:'مسار العمل الكامل',message:'تحتاج دورة العمل إلى بيانات اختبار وصلاحيات معزولة، ولا تكفي لقطة من بعض الجداول.'},
}
export const PHOENIX_PHASES: readonly DiagnosticPhaseId[] = ['kernel','connectivity','schema','indexes','rls','storage','fefo','ai','auth','performance','golden']
export const TITANOS_PHASES: readonly DiagnosticPhaseId[] = ['connectivity','schema','rls','storage','fefo','ai','auth']
export function diagnosticPhase(id: DiagnosticPhaseId): DiagnosticStatus {
  return {id,status:id==='auth'?'verified':'not_tested',...PHASES[id]}
}
export type DiagnosticReport = {scope:'administrator_authorization_only'; phases:DiagnosticStatus[]}

/** Only the exact canonical phases for this report are accepted. */
export function validateDiagnosticReport(value:unknown,ids:readonly DiagnosticPhaseId[]):DiagnosticReport {
  if(typeof value!=='object'||value===null)throw new Error('invalid report')
  const r=value as Record<string,unknown>
  if(r.scope!=='administrator_authorization_only'||Object.keys(r).length!==2||!Array.isArray(r.phases)||r.phases.length!==ids.length)throw new Error('invalid report')
  const phases=ids.map(diagnosticPhase)
  for(const [index,expected] of phases.entries()){
    const actual=r.phases[index]
    if(typeof actual!=='object'||actual===null||Object.keys(actual).length!==4||Object.entries(expected).some(([k,v])=>actual[k]!==v))throw new Error('invalid phase')
  }
  return {scope:'administrator_authorization_only',phases}
}
