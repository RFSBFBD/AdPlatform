export type Lang = 'en' | 'ar';

export interface Item { t: string; d: string; }
export interface Feature extends Item { icon: string; }

export interface LandingCopy {
  dir: 'ltr' | 'rtl';
  switchTo: string;
  signIn: string;
  demo: string;
  seeHow: string;
  eyebrow: string;
  heroTitle: string;
  heroAccent: string;
  heroSub: string;
  platformsLabel: string;
  sampleNote: string;
  mock: {
    spend: string; clicks: string; conversions: string; notAvailable: string; chartTitle: string;
    reportLink: string; reportSub: string; suggested: string; connected: string;
  };
  problemTitle: string;
  problems: (Item & { icon: string })[];
  stepsTitle: string;
  steps: Item[];
  featuresTitle: string;
  featuresSub: string;
  features: Feature[];
  engineTitle: string;
  engineText: string;
  engineBullets: string[];
  badges: { actual: string; expected: string; scenario: string };
  trustTitle: string;
  trust: (Item & { icon: string })[];
  forTitle: string;
  forText: string;
  finalTitle: string;
  finalSub: string;
  footer: string;
  consentText: string;
  consentYes: string;
  consentNo: string;
  privacyLink: string;
}

/** Owner's WhatsApp (given by the owner on 2026-12-02). Empty would hide the demo button. */
export const DEMO_CONTACT_URL = 'https://wa.me/201055370118';

export const PLATFORM_NAMES = ['Meta (Facebook + Instagram)', 'Google Ads', 'TikTok Ads', 'Snapchat Ads', 'X Ads'];

/** Every claim below is something the product does today. No prices, no customer numbers, no testimonials. */
export const COPY: Record<Lang, LandingCopy> = {
  en: {
    dir: 'ltr', switchTo: 'العربية', signIn: 'Sign in', demo: 'Request a demo', seeHow: 'See how it works',
    eyebrow: 'For agencies running ads on more than one platform',
    heroTitle: 'Stop guessing where your clients\' budget should go.',
    heroAccent: 'budget',
    heroSub: 'AdPlatform pulls every client\'s campaign data from Meta, Google, TikTok, Snapchat and X into one place, shows where each number came from, and uses exact math to suggest the next budget move. You stay in control.',
    platformsLabel: 'Connects to',
    sampleNote: 'Illustrative preview with sample numbers',
    mock: {
      spend: 'Spend', clicks: 'Clicks', conversions: 'Conversions', notAvailable: 'Not available',
      chartTitle: 'Last 30 days, by platform', reportLink: 'Client report link', reportSub: 'Read-only, branded, revocable',
      suggested: 'Suggested split', connected: 'Connected'
    },
    problemTitle: 'The week you lose to spreadsheets',
    problems: [
      { icon: 'tabs', t: 'Five dashboards, five definitions', d: 'Spend and conversions mean different things on each platform. The spreadsheet in the middle hides the gaps.' },
      { icon: 'dice', t: 'Budget moves on gut feeling', d: 'Shifting money between channels is guesswork when nobody can show the working behind the number.' },
      { icon: 'clock', t: 'Reports that eat half a day', d: 'Copying numbers per client into slides, then explaining why they do not match the platform.' },
    ],
    stepsTitle: 'From scattered data to a clear decision',
    steps: [
      { t: 'Connect', d: 'Sign in to each ad platform with its official login. In-app guides walk you through every step.' },
      { t: 'See', d: 'Reports from every platform land in one dashboard, per client, with data-quality checks before anything is shown.' },
      { t: 'Decide', d: 'An optimizer computes budget splits in code. An AI assistant you control can explain them. You approve what happens next.' },
    ],
    featuresTitle: 'Everything an agency needs to report and decide',
    featuresSub: 'Built around how agencies actually work: many clients, many platforms, and numbers you have to defend.',
    features: [
      { icon: 'layers', t: 'Unified reporting', d: 'Five platforms in one dashboard. Totals stay per currency and are never silently converted.' },
      { icon: 'workspace', t: 'Client workspaces', d: 'One workspace per client. Switch client in one click and every page follows.' },
      { icon: 'link', t: 'Client report link', d: 'Send a branded, read-only report. Revoke it any time. Print it as a PDF.' },
      { icon: 'engine', t: 'Operations research engine', d: 'Budget allocation solved by an optimizer, not guessed by a chatbot. Exact decimal math on recorded figures.' },
      { icon: 'tag', t: 'Evidence on every number', d: 'Figures are labeled ACTUAL, EXPECTED or SCENARIO, with their source, so you can defend them to a client.' },
      { icon: 'gate', t: 'Data-quality gate', d: 'Missing or conflicting data is flagged and held back. It is never filled with zeros.' },
      { icon: 'team', t: 'Team roles', d: 'Owner, Admin, Analyst and Viewer. The owner account is protected from removal.' },
      { icon: 'looker', t: 'Looker Studio connector', d: 'Pull the same numbers into the reports your clients already know.' },
    ],
    engineTitle: 'Budget advice you can show your working for',
    engineText: 'The optimizer, not a chatbot, computes the split. Every figure carries a label that says what kind of number it is.',
    engineBullets: [
      'Exact decimal math on recorded figures',
      'The AI explains the result. It does not invent numbers',
      'Suggestions only. Nothing changes in your campaigns without you',
    ],
    badges: { actual: 'ACTUAL: reported by the platform', expected: 'EXPECTED: modeled from actuals', scenario: 'SCENARIO: what-if you set' },
    trustTitle: 'Built to be trusted',
    trust: [
      { icon: 'shield', t: 'Suggestions only', d: 'AdPlatform never edits your campaigns or spends your money.' },
      { icon: 'null', t: 'No fake zeros', d: 'Missing data shows as "not available", never as 0.' },
      { icon: 'key', t: 'Your AI key stays yours', d: 'The AI explains the optimizer\'s result and does not make up numbers.' },
      { icon: 'plug', t: 'Official logins only', d: 'Ad accounts connect through each platform\'s own login. Disconnect any time.' },
    ],
    forTitle: 'Made for agencies',
    forText: 'If you run ads for several clients across more than one platform, AdPlatform replaces the spreadsheet in the middle: one place to see results, explain them and decide the next budget move.',
    finalTitle: 'Ready to see it on your own accounts?',
    finalSub: 'Sign in and connect your first platform. Add a client workspace and send your first report link.',
    footer: 'AdPlatform. Figures are platform-reported, not profit.',
    consentText: 'We would like to count visits, clicks and scroll depth on this page to improve it. This stores a random ID in your browser. We do not store your name, email or IP address in these statistics. You can withdraw any time.',
    consentYes: 'Allow', consentNo: 'No thanks', privacyLink: 'Privacy and tracking settings',
  },
  ar: {
    dir: 'rtl', switchTo: 'English', signIn: 'تسجيل الدخول', demo: 'اطلب عرضًا تجريبيًا', seeHow: 'شاهد كيف تعمل',
    eyebrow: 'لوكالات الإعلانات التي تدير حملات على أكثر من منصة',
    heroTitle: 'كفى تخمينًا في توزيع ميزانية عملائك.',
    heroAccent: 'ميزانية',
    heroSub: 'يجمع AdPlatform بيانات حملات كل عميل من Meta وGoogle وTikTok وSnapchat وX في مكان واحد، ويُظهر مصدر كل رقم، ويستخدم الحساب الدقيق ليقترح خطوة الميزانية التالية. والقرار يبقى لك.',
    platformsLabel: 'يتصل بـ',
    sampleNote: 'معاينة توضيحية بأرقام تجريبية',
    mock: {
      spend: 'الإنفاق', clicks: 'النقرات', conversions: 'التحويلات', notAvailable: 'غير متاح',
      chartTitle: 'آخر 30 يومًا حسب المنصة', reportLink: 'رابط تقرير العميل', reportSub: 'للقراءة فقط، بهويتك، قابل للإلغاء',
      suggested: 'التوزيع المقترح', connected: 'متصل'
    },
    problemTitle: 'الأسبوع الذي يضيع في جداول البيانات',
    problems: [
      { icon: 'tabs', t: 'خمس لوحات وخمسة تعريفات', d: 'الإنفاق والتحويلات يعنيان أشياء مختلفة في كل منصة، والجدول الذي يجمعها يخفي هذه الفروق.' },
      { icon: 'dice', t: 'قرارات ميزانية بالحدس', d: 'نقل المال بين القنوات تخمين عندما لا يستطيع أحد أن يعرض الحساب خلف الرقم.' },
      { icon: 'clock', t: 'تقارير تأكل نصف يوم', d: 'نسخ الأرقام لكل عميل إلى شرائح، ثم شرح سبب اختلافها عن المنصة.' },
    ],
    stepsTitle: 'من بيانات مبعثرة إلى قرار واضح',
    steps: [
      { t: 'اربط', d: 'سجّل الدخول إلى كل منصة إعلانية بحسابها الرسمي. أدلة داخل التطبيق ترشدك في كل خطوة.' },
      { t: 'شاهد', d: 'تصل التقارير من كل المنصات إلى لوحة واحدة لكل عميل، مع فحص جودة البيانات قبل عرض أي رقم.' },
      { t: 'قرّر', d: 'يحسب المُحسِّن توزيع الميزانية بالكود، ويشرحه مساعد ذكاء اصطناعي تتحكم فيه، وأنت من يوافق على ما يحدث بعد ذلك.' },
    ],
    featuresTitle: 'كل ما تحتاجه الوكالة للتقارير والقرارات',
    featuresSub: 'مصمم لطريقة عمل الوكالات: عملاء كثيرون، ومنصات كثيرة، وأرقام عليك أن تدافع عنها.',
    features: [
      { icon: 'layers', t: 'تقارير موحّدة', d: 'خمس منصات في لوحة واحدة. تبقى الإجماليات بكل عملة ولا تُحوَّل بصمت.' },
      { icon: 'workspace', t: 'مساحة لكل عميل', d: 'مساحة عمل مستقلة لكل عميل. بدّل العميل بنقرة وتتبعه كل الصفحات.' },
      { icon: 'link', t: 'رابط تقرير للعميل', d: 'أرسل تقريرًا بهويتك للقراءة فقط. ألغِه متى شئت، واطبعه كملف PDF.' },
      { icon: 'engine', t: 'محرك بحوث العمليات', d: 'توزيع الميزانية يحسبه مُحسِّن، لا يخمّنه روبوت دردشة. حساب عشري دقيق على أرقام مسجّلة.' },
      { icon: 'tag', t: 'دليل خلف كل رقم', d: 'كل رقم موسوم ACTUAL أو EXPECTED أو SCENARIO مع مصدره، لتدافع عنه أمام العميل.' },
      { icon: 'gate', t: 'بوابة جودة البيانات', d: 'البيانات الناقصة أو المتعارضة يُشار إليها وتُحجَب، ولا تُملأ بأصفار.' },
      { icon: 'team', t: 'أدوار الفريق', d: 'مالك ومدير ومحلل ومشاهد. وحساب المالك محمي من الحذف.' },
      { icon: 'looker', t: 'موصّل Looker Studio', d: 'اسحب الأرقام نفسها إلى التقارير التي يعرفها عملاؤك.' },
    ],
    engineTitle: 'نصيحة ميزانية تستطيع أن تعرض حسابها',
    engineText: 'المُحسِّن، لا روبوت الدردشة، هو من يحسب التوزيع. وكل رقم يحمل وسمًا يوضح نوعه.',
    engineBullets: [
      'حساب عشري دقيق على أرقام مسجّلة',
      'الذكاء الاصطناعي يشرح النتيجة ولا يختلق أرقامًا',
      'اقتراحات فقط. لا يتغير شيء في حملاتك دون موافقتك',
    ],
    badges: { actual: 'ACTUAL: أرقام أبلغت عنها المنصة', expected: 'EXPECTED: مُقدَّرة من الأرقام الفعلية', scenario: 'SCENARIO: سيناريو تضعه أنت' },
    trustTitle: 'مبني لتثق به',
    trust: [
      { icon: 'shield', t: 'اقتراحات فقط', d: 'لا يعدّل AdPlatform حملاتك ولا ينفق مالك.' },
      { icon: 'null', t: 'لا أصفار مزيفة', d: 'البيانات الناقصة تظهر "غير متاح" وليس 0.' },
      { icon: 'key', t: 'مفتاح الذكاء الاصطناعي لك', d: 'الذكاء الاصطناعي يشرح نتيجة المُحسِّن ولا يختلق أرقامًا.' },
      { icon: 'plug', t: 'تسجيل دخول رسمي فقط', d: 'تُربط الحسابات الإعلانية عبر تسجيل الدخول الرسمي لكل منصة، ويمكنك فصلها في أي وقت.' },
    ],
    forTitle: 'صُنع للوكالات',
    forText: 'إذا كنت تدير إعلانات لعدة عملاء على أكثر من منصة، فإن AdPlatform يحل محل الجدول الذي في المنتصف: مكان واحد ترى فيه النتائج وتشرحها وتقرر خطوة الميزانية التالية.',
    finalTitle: 'جاهز لتراه على حساباتك؟',
    finalSub: 'سجّل الدخول واربط أول منصة، ثم أضف مساحة عميل وأرسل أول رابط تقرير.',
    footer: 'AdPlatform. الأرقام مبلَّغ عنها من المنصات وليست أرباحًا.',
    consentText: 'نود أن نعدّ الزيارات والنقرات وعمق التمرير في هذه الصفحة لتحسينها. يُخزَّن لذلك رقم عشوائي في متصفحك. لا نخزّن اسمك ولا بريدك ولا عنوان IP في هذه الإحصائيات. ويمكنك سحب موافقتك في أي وقت.',
    consentYes: 'موافق', consentNo: 'لا شكرًا', privacyLink: 'الخصوصية وإعدادات التتبع',
  },
};
