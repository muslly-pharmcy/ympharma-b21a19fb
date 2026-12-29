// Offline review-only combinations. No contact lists, provider, storage or campaign execution.
type Option = { id: string; label: string; text: string }
type Channel = Option & { metric: string; task: string }
type Theme = Option & { cta: string }

export const marketingThemes: readonly Theme[] = [
  { id:'care', label:'العناية اليومية', text:'تعرّفي على خيارات العناية اليومية غير العلاجية في صيدلية المصلي.', cta:'اسألي عن خيارات العناية العامة قبل اختيار المنتج.' },
  { id:'beauty', label:'الجمال والعناية بالبشرة', text:'نرتب مستحضرات التجميل حسب الاستخدام والمكونات المدونة على العبوة.', cta:'استفسري عن مكونات مستحضرات التجميل وطريقة قراءة العبوة.' },
  { id:'hair', label:'العناية بالشعر', text:'اختيار مستحضرات الشعر يبدأ بمعرفة الاستخدام المكتوب على العبوة.', cta:'اسألي عن خيارات العناية العامة بالشعر.' },
  { id:'hygiene', label:'النظافة الشخصية', text:'نقدم معلومات عامة عن أقسام النظافة الشخصية وطريقة اختيار عبواتها.', cta:'استفسر عن أقسام النظافة الشخصية قبل الزيارة.' },
  { id:'travel', label:'مستلزمات السفر', text:'قبل السفر، جهّز قائمة بمستلزمات العناية الشخصية غير الدوائية.', cta:'اطلب المساعدة في معرفة أقسام مستلزمات السفر المتاحة.' },
  { id:'location', label:'موقع الصيدلية في عدن', text:'هل تخطط لزيارة صيدلية المصلي في عدن؟ تحقق من الموقع قبل الانطلاق.', cta:'اسأل عن الاتجاهات وساعات العمل المعتمدة.' },
  { id:'service', label:'سهولة الاستفسار', text:'يمكنك الاستفسار عن اسم الصنف وخدمات الصيدلية قبل اتخاذ القرار.', cta:'اطلب توضيحًا من فريق الصيدلية قبل الشراء.' },
  { id:'trust', label:'الوضوح والثقة', text:'تأكد من الاسم والعبوة، واسأل فريق الصيدلية عند وجود أي لبس.', cta:'اطلب توضيح بيانات المنتج ومصدره قبل الاختيار.' },
  { id:'delivery', label:'الاستفسار عن التوصيل', text:'قبل ترتيب الزيارة أو التوصيل في عدن، تحقق من نطاق الخدمة وتفاصيلها.', cta:'استفسر عن إمكانية التوصيل والتوقيت والتكلفة قبل الطلب.' },
  { id:'feedback', label:'تحسين تجربة الزيارة', text:'شاركنا اقتراحًا عامًا يساعدنا على جعل تجربة الصيدلية أوضح وأسهل.', cta:'اقترح تحسينًا عامًا دون ذكر بيانات شخصية أو طبية.' },
]
export const marketingAudiences: readonly Option[] = [
  { id:'public', label:'جمهور عام', text:'معلومة عامة لكل من يرغب في التعرف على الصيدلية.' },
  { id:'first-visit', label:'التخطيط لأول زيارة', text:'لمن يخطط لزيارة لأول مرة ويبحث عن معلومات بسيطة.' },
  { id:'aden', label:'المهتمون بخدمات عدن', text:'لمن يبحث عن خدمات صيدلية المصلي في عدن.' },
  { id:'website', label:'متصفحو الموقع طوعًا', text:'لمن يتصفح موقعنا باختياره ويحب معرفة الأقسام.' },
  { id:'window', label:'المارة قرب الصيدلية', text:'للمارة الذين يرغبون في الاطلاع على خدماتنا العامة.' },
  { id:'self-care', label:'مهتمون بالعناية العامة طوعًا', text:'لمن اختار الاطلاع على أفكار العناية العامة.' },
  { id:'beauty-interest', label:'مهتمون بالتجميل طوعًا', text:'لمن اختار الاطلاع على أقسام التجميل والعناية.' },
  { id:'gift', label:'باحثون عن أفكار عناية شخصية', text:'لمن يبحث طوعًا عن أفكار لمستلزمات العناية الشخصية.' },
  { id:'busy', label:'من يرغب في تخطيط زيارته', text:'لمن يفضل التخطيط قبل الزيارة والاستفسار مسبقًا.' },
  { id:'voluntary-return', label:'من يعود طوعًا للمحتوى العام', text:'لمن يعود باختياره إلى محتوى الصيدلية العام دون قوائم اتصال أو تتبع.' },
]
export const marketingHooks: readonly Option[] = [
  { id:'question', label:'سؤال افتتاحي', text:'كيف تجعل زيارتك للصيدلية أسهل؟' },
  { id:'checklist', label:'قائمة مبسطة', text:'ثلاث خطوات: اقرأ المعلومات، تحقق من التفاصيل، ثم اسأل.' },
  { id:'faq', label:'سؤال شائع', text:'سؤال شائع: كيف أتأكد من التفاصيل قبل الشراء؟' },
  { id:'tip', label:'نصيحة تنظيمية', text:'فكرة بسيطة: جهّز قائمة استفساراتك قبل الزيارة.' },
  { id:'story', label:'موقف افتراضي', text:'تخيل أنك تخطط لزيارة وتريد أن تعرف من أين تبدأ.' },
  { id:'guide', label:'دليل سريع', text:'دليل سريع لتسهيل الوصول إلى المعلومة المناسبة.' },
  { id:'choice', label:'اختيار الخطوة التالية', text:'هل تفضل الاستفسار أولًا أم التخطيط للزيارة؟' },
  { id:'tour', label:'جولة تعريفية', text:'خلّينا نتعرف على أقسام الصيدلية خطوة خطوة.' },
  { id:'local', label:'ترحيب عدني', text:'حيّاكم الله في عدن، خلّونا نسهّل عليكم معرفة الخدمات.' },
  { id:'summary', label:'خلاصة قصيرة', text:'المهم: معلومات واضحة، وخطوة تالية بسيطة.' },
]
export const marketingChannels: readonly Channel[] = [
  { id:'web-card', label:'بطاقة الموقع', text:'صيغة بطاقة تعريفية على الموقع', task:'صمّم بطاقة واضحة مع زر استفسار عام؛ راجع الرابط قبل التفعيل اليدوي.', metric:'عدد الاستفسارات العامة من البطاقة وفق إحصاء مجمّع مشروع.' },
  { id:'faq-page', label:'صفحة الأسئلة الشائعة', text:'صيغة سؤال وجواب في الموقع', task:'ضع النص في صفحة أسئلة الخدمات العامة؛ راجع وضوح العنوان.', metric:'عدد مرات فتح قسم الأسئلة العامة بتجميع غير شخصي.' },
  { id:'public-post', label:'منشور عام', text:'صيغة منشور عام على صفحة الصيدلية', task:'صمّم منشورًا عامًا دون تحديد أفراد أو قوائم عملاء؛ راجع النص والصورة.', metric:'عدد التفاعلات العامة الظاهرة بعد النشر المصرح.' },
  { id:'story-card', label:'قصة مرئية عامة', text:'صيغة قصة مرئية قصيرة', task:'قسّم النص إلى شريحتين قابلتين للقراءة وأضف دعوة استفسار عامة.', metric:'إجمالي مشاهدات القصة من الإحصاءات المجمعة المتاحة.' },
  { id:'public-video', label:'فيديو تعريفي عام', text:'صيغة فيديو تعريفي قصير', task:'اقرأ النص بصوت واضح مع صور غير شخصية أو مرخصة وتعليق مكتوب.', metric:'عدد مرات مشاهدة الفيديو وفق إجمالي المنصة المتاح.' },
  { id:'window-sign', label:'لافتة واجهة', text:'صيغة لافتة تعريفية أمام الصيدلية', task:'اختصر النص بخط كبير واطبع اللافتة بعد مراجعة الموقع الفعلي.', metric:'عدد الاستفسارات العامة عن اللافتة، بإحصاء يدوي مجمّع.' },
  { id:'counter-card', label:'بطاقة على المنضدة', text:'صيغة بطاقة تعريفية عند نقطة الخدمة', task:'ضع البطاقة في مكان واضح؛ لا تسجل معلومات الزائرين.', metric:'عدد البطاقات المأخوذة، دون أسماء أو بيانات زوار.' },
  { id:'public-qr', label:'رمز QR للموقع العام', text:'صيغة بطاقة QR تعريفية', task:'جهّز رمزًا للرابط العام المعتمد فقط وتحقق منه على الهاتف قبل الطباعة.', metric:'إجمالي فتح الرابط العام إذا كانت الإحصاءات المجمعة متاحة.' },
  { id:'business-profile', label:'تعريف النشاط المحلي', text:'صيغة تحديث تعريفي للنشاط المحلي العام', task:'راجع العنوان والساعات من المالك وضع نصًا واضحًا في الملف العام المعتمد.', metric:'إجمالي النقرات العامة للاتجاهات أو الموقع من لوحة النشاط.' },
  { id:'whatsapp-inquiry', label:'مدخل استفسار واتساب طوعي', text:'صيغة تعريف بوسيلة استفسار يبدؤها الزائر طوعًا', task:'راجع زر الاستفسار الرسمي المعتمد قبل إضافة وصف عام له؛ لا ترسل رسالة أو تجمع أرقامًا.', metric:'إجمالي نقرات مدخل الاستفسار إن توفرت إحصاءات مجمعة مشروعة، وليس عدد الرسائل أو التحويلات.' },
]
type Filters = Partial<Record<'theme' | 'audience' | 'hook' | 'channel', string>>
export const MARKETING_IDEA_COUNT = marketingThemes.length * marketingAudiences.length * marketingHooks.length * marketingChannels.length
export function getMarketingIdeas(filters: Filters, requestedPage = 1, requestedSize = 12) {
  const select = <T extends Option>(options: readonly T[], filter?: string) =>
    filter ? options.filter(option => option.id === filter) : options
  const themes=select(marketingThemes,filters.theme)
  const audiences=select(marketingAudiences,filters.audience)
  const hooks=select(marketingHooks,filters.hook)
  const channels=select(marketingChannels,filters.channel)
  const total=themes.length * audiences.length * hooks.length * channels.length
  const pageSize=Number.isFinite(requestedSize)?Math.max(1,Math.min(30,Math.floor(requestedSize))):12
  const pageCount=Math.max(1,Math.ceil(total/pageSize))
  const page=Number.isFinite(requestedPage)?Math.max(1,Math.min(pageCount,Math.floor(requestedPage))):1
  // Mixed radix: generate only requested page, no 10k listing materialized.
  const rows=Array.from({length:Math.max(0,Math.min(pageSize,total-(page-1)*pageSize))},(_,offset)=>{
    let index=(page-1)*pageSize+offset
    const channel=channels[index%channels.length];index=Math.floor(index/channels.length)
    const hook=hooks[index%hooks.length];index=Math.floor(index/hooks.length)
    const audience=audiences[index%audiences.length];index=Math.floor(index/audiences.length)
    const theme=themes[index]
    return {
      id:`MP-${theme.id}-${audience.id}-${hook.id}-${channel.id}`,
      theme,audience,hook,channel,
      draft:`${channel.text}\n${hook.text}\n${audience.text}\n${theme.text}\n${theme.cta}`,
      cta:theme.cta, metric:channel.metric, task:channel.task,
      checklist:[
        'تحقق من الموقع والساعات والخدمة والتوفر والأسعار من المصدر قبل الاعتماد؛ لا تضف وعودًا أو خصومات غير مثبتة.',
        'راجع المحتوى مع الصيدلي المسؤول، دون ادعاءات علاجية أو ترويج دوائي أو توجيه علاجي شخصي.',
        'استخدم محتوى عامًا فقط، دون سجلات عملاء أو استهداف صحي أو رسائل جماعية؛ راجع إذن النشر يدويًا.',
        'اختر وسيلة قياس إجمالية دون تتبع أفراد؛ اترك النتائج غير معروفة حتى تتوفر بيانات فعلية.',
      ],
    }
  })
  return { total,page,pageCount,pageSize,rows }
}
export type MarketingFilters = Filters

// Suggested first steps, not performance rankings.
export const marketingPriorities: readonly {label:string; filters:MarketingFilters}[] = [
  {label:'الموقع والاتجاهات عبر QR',filters:{theme:'location',audience:'aden',hook:'guide',channel:'public-qr'}},
  {label:'استفسار واتساب يبدؤه الزائر',filters:{theme:'service',audience:'website',hook:'choice',channel:'whatsapp-inquiry'}},
  {label:'العناية العامة للنساء',filters:{theme:'care',audience:'self-care',hook:'tip',channel:'public-post'}},
  {label:'توضيح التوصيل قبل الطلب',filters:{theme:'delivery',audience:'busy',hook:'faq',channel:'faq-page'}},
  {label:'الثقة والوضوح في الخدمات',filters:{theme:'trust',audience:'first-visit',hook:'checklist',channel:'counter-card'}},
  {label:'تشجيع العودة الطوعية للمحتوى',filters:{theme:'feedback',audience:'voluntary-return',hook:'question',channel:'web-card'}},
]
