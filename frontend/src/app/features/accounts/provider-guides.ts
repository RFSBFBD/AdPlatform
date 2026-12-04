/**
 * Per-platform connection guides. Every link below was read on the official site on 2026-11-22 and re-verified live on 2026-12-02.
 * `built` says whether this codebase has a working adapter (code only, never run against a live provider).
 */
export interface ProviderGuide {
  id: 'meta' | 'google' | 'tiktok' | 'snapchat' | 'x';
  built: boolean;
  portalLabel: string;
  portalUrl: string;
  docs: { label: string; url: string }[];
  steps: string[];
  needs: string[];
  limits: string[];
}

export const PROVIDER_GUIDES: Record<ProviderGuide['id'], ProviderGuide> = {
  x: {
    id:'x',built:true,portalLabel:'مرجع X OAuth API',portalUrl:'https://docs.x.com/resources/fundamentals/authentication/api-reference.md',
    docs:[{label:'عقد تحليلات الإعلانات',url:'https://docs.x.com/x-ads-api/analytics.md'}],
    steps:['استخدم تطبيقاً معتمداً لـAds API بمفتاح وسر المستهلك من OAuth1، وليس بيانات اعتماد عميل OAuth2.','سجّل عنوان الاستدعاء /accounts المسموح به بالضبط في إعدادات مطوّري X وفي هذا النشر.','احفظ بيانات المستهلك في لوحة الإدارة، ثم اربط بصفتك مالك الحساب، ثم اختر الحسابات المكتشفة. يُحفظ رمز الطلب وسرّه مشفّرين لمدة 10 دقائق.'],
    needs:['صلاحية تطبيق معتمد لـAds API','وصول المستخدم إلى حسابات إعلانية معروفة المنطقة الزمنية وعملة التمويل'],
    limits:['تسليم الحملات فقط لمدة 1 إلى 7 أيام مكتملة بتوقيت الحساب على ALL_ON_TWITTER. بلا استيراد إيراد المشتريات ولا تجديد OAuth2.','يذكر مرجع OAuth الرسمي أن OAuth 1.0a معطّل للتطبيقات الجديدة ومقرر إيقافه في 2027-01-31؛ والمحوّل الحالي يدعم OAuth1 فقط، لذلك قد لا يمكن ربط تطبيق X جديد حتى يُبنى دعم OAuth2.','أمثلة الرموز في النموذج تتعارض مع جدول استجابة JSON؛ لمساري التحليل اختبارات بيانات ثابتة وليس إثباتاً مباشراً.','المؤشرات الفارغة والشرائح المتداخلة تُستبعد. تُعاد مراجعة عملات التمويل قبل التقرير.']
  },
  tiktok: {
    id: 'tiktok',
    built: true,
    portalLabel: 'بوابة TikTok API for Business',
    portalUrl: 'https://business-api.tiktok.com/portal',
    docs: [
      { label: 'التسجيل كمطوّر', url: 'https://business-api.tiktok.com/portal/docs/register-as-a-developer/v1.3' },
      { label: 'إنشاء تطبيق مطوّر', url: 'https://business-api.tiktok.com/portal/docs/create-a-developer-app/v1.3' },
      { label: 'تفويض المعلن', url: 'https://business-api.tiktok.com/portal/docs/marketing-api-authorization/v1.3' },
    ],
    steps: [
      'افتح البوابة وسجّل الدخول بحساب TikTok For Business واختر Become a Developer.',
      'بعد اعتماد ملف المطوّر، اختر Create an App لـMarketing API (وليس TikTok Shop).',
      'اضبط عنوان إعادة التوجيه للمعلن على عنوان الاستدعاء الخاص بهذه المنصة واختر صلاحيات القراءة للحملات والتقارير.',
      'احفظ App ID وSecret في الخطوة 1 (للمدير فقط) في هذه الصفحة، ثم اضغط ربط ووافق بصفتك المعلن.',
    ],
    needs: ['حساب TikTok For Business', 'بريد شركة على نطاق شركة موثّق وموقع شركة عام (يطلبهما التسجيل)'],
    limits: ['TikTok Shop Partner Center منتج مختلف ومفاتيحه لا تعمل هنا.', 'اعتماد المطوّر والتطبيق يدوي ومدته غير معلنة.'],
  },
  meta: {
    id: 'meta',
    built: true,
    portalLabel: 'Meta: Ads Management Standard Access (الصفحة الرسمية)',
    portalUrl: 'https://developers.facebook.com/docs/features-reference/ads-management-standard-access/',
    docs: [
      { label: 'Ads Management Standard Access', url: 'https://developers.facebook.com/docs/features-reference/ads-management-standard-access/' },
      { label: 'مرجع الصلاحيات', url: 'https://developers.facebook.com/docs/permissions/' },
    ],
    steps: [
      'أنشئ تطبيق مطوّر على Meta وأضف Marketing API.',
      'اربط التطبيق بالـBusiness الذي يملك الحساب الإعلاني.',
      'احفظ App ID وSecret في الخطوة 1 (للمدير فقط) في هذه الصفحة، ثم اضغط ربط ووافق بمستخدم لديه صلاحية على الحساب الإعلاني.',
    ],
    needs: ['تطبيق مطوّر على Meta', 'مستخدم لديه وصول إلى الحساب الإعلاني'],
    limits: ['قراءة بيانات لا تملكها تحتاج مراجعة تطبيق Meta وتوثيق Business (Advanced Access).', 'حساباتك الإعلانية الخاصة قد تعمل بـStandard Access؛ راجع الصفحة أعلاه.'],
  },
  google: {
    id: 'google',
    built: true,
    portalLabel: 'البدء السريع مع Google Ads API',
    portalUrl: 'https://developers.google.com/google-ads/api/docs/get-started/make-first-call',
    docs: [{ label: 'البدء السريع (رمز المطوّر وOAuth وحساب المدير)', url: 'https://developers.google.com/google-ads/api/docs/get-started/make-first-call' }],
    steps: [
      'أنشئ حساب مدير Google Ads (لازم للحصول على رمز المطوّر) واطلب الرمز من API Center.',
      'أنشئ مشروع Google Cloud وبيانات اعتماد OAuth.',
      'احفظ معرّف العميل والسر ورمز المطوّر في الخطوة 1 (للمدير فقط) في هذه الصفحة، ثم اضغط ربط.',
    ],
    needs: ['حساب مدير Google Ads', 'رابط موقع شركة يعمل وبريد اتصال API مُراقَب لطلب الرمز'],
    limits: ['لرمز المطوّر مستوى وصول يحدّ من عدد الاستدعاءات اليومية.', 'عند الوصول عبر حساب مدير، يلزم معرّف العميل الخاص به.'],
  },
  snapchat: {
    id: 'snapchat',
    built: true,
    portalLabel: 'Snap Business Manager (تطبيق OAuth)',
    portalUrl: 'https://businesshelp.snapchat.com/s/article/api-apply?language=en_GB',
    docs: [
      { label: 'الوصول إلى Marketing API', url: 'https://businesshelp.snapchat.com/s/article/api-apply?language=en_GB' },
      { label: 'المصادقة', url: 'https://developers.snap.com/marketing-api/Ads-API/authentication' },
      { label: 'القياس (الإحصاءات)', url: 'https://developers.snap.com/marketing-api/Ads-API/measurement' },
    ],
    steps: [
      'في Ads Manager افتح Business Dashboard ثم Business Details ثم + OAuth App، ووافق على الشروط واحفظ.',
      'أدخل اسماً وعنوان إعادة التوجيه. يظهر سر العميل مرة واحدة فقط، فاحتفظ به.',
      'يستخدم التفويض accounts.snapchat.com بالنطاق snapchat-marketing-api. تدوم رموز الوصول 60 دقيقة وتحتاج رمز تجديد.',
    ],
    needs: ['حساب أعمال Snap ودور Organization Admin', 'منظمة وحساب إعلاني في Business Manager'],
    limits: ['التقارير على مستوى الحساب يومياً فقط (بلا تفصيل للحملات حالياً).', 'قيمة الشراء متاحة فقط للإعلانات المتتبَّعة بـSnap Pixel؛ ودونه يظهر الإيراد 0 وتُستبعد Snapchat من نموذج OR مع ذكر السبب.', 'تُبلّغ Snapchat عن السحب للأعلى (swipe-ups) وتُخزَّن في عمود النقرات وليست نقرات على الروابط.', 'يُرجَع الإنفاق بالوحدة الصغرى (micro) لعملة الحساب الإعلاني ويُحوَّل إلى وحدات عادية.'],
  },
};
