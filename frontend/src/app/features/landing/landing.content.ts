export type Lang = 'en' | 'ar';

export interface Item { t: string; d: string; }
export interface Feature extends Item { icon: string; }
export interface Chapter { k: string; t: string; d: string; }
export interface PlanText { name: string; who: string; gives: string[]; soon?: string[]; }

export interface LandingCopy {
  dir: 'ltr' | 'rtl';
  switchTo: string; signIn: string; createAccount: string; demo: string; seeHow: string;
  navStory: string; navPlans: string; navFeatures: string;
  eyebrow: string; heroTitle: string; heroTag: string; heroSub: string;
  filmAlt: string; filmSrc: string; filmPoster: string; platformsLabel: string; readyLabel: string; soonRowLabel: string; sampleNote: string; chartTitle: string;
  servicesTitle: string; servicesLead: string; services: Chapter[];
  suggestTitle: string; suggestLead: string; suggestName: string; suggestEmail: string; suggestMessage: string;
  suggestSend: string; suggestSending: string; suggestThanks: string; suggestError: string;
  stepsTitle: string; steps: Item[];
  featuresTitle: string; featuresSub: string; features: Feature[];
  scenesTitle: string; scenesLead: string; scenes: (Item & { img: string })[];
  engineTitle: string; engineText: string; engineBullets: string[];
  badges: { actual: string; expected: string; scenario: string };
  trustTitle: string; trust: (Item & { icon: string })[];
  plansTitle: string; plansLead: string;
  monthly: string; yearly: string; perMonth: string; perYear: string; yearlyHint: string;
  perWorkspace: string; from: string; custom: string; soonLabel: string; extraWs: string;
  usageTitle: string; usage: string; plans: PlanText[];
  choosePlan: string; contactPlan: string; signUp: string; mostChosen: string; allPlans: string;
  finalTitle: string; finalSub: string; footer: string;
  footAbout: string; footNav: string; footPlatforms: string; footContact: string; footWhatsapp: string; footRights: string;
  consentText: string; consentYes: string; consentNo: string; privacyLink: string; termsLink: string;
}

/** Owner's WhatsApp (given by the owner on 2026-12-02). Empty would hide the demo button. */
export const DEMO_CONTACT_URL = 'https://wa.me/201055370118';

export const PLATFORM_NAMES = ['Meta (Facebook + Instagram)', 'Google Ads', 'TikTok Ads', 'Snapchat Ads', 'X Ads'];

/** Strip status mirrors the code, not the sales pitch: connectors are built, none is live-verified, so nothing says "connected".
 *  'ready' = OAuth connector built; 'partial' = built with a known limit (note); 'soon' = adapter exists in code but is switched off. */
export const PLATFORM_STRIP: { n: string; s: 'ready' | 'partial' | 'soon'; ar?: string; en?: string }[] = [
  { n: 'Meta', s: 'ready' }, { n: 'Google Ads', s: 'ready' }, { n: 'TikTok Ads', s: 'ready' },
  { n: 'Snapchat', s: 'partial', ar: 'الإنفاق فقط', en: 'spend only' }, { n: 'X Ads', s: 'partial', ar: 'التوصيل فقط', en: 'delivery only' },
  { n: 'Pinterest', s: 'soon' }, { n: 'LinkedIn', s: 'soon' }, { n: 'Microsoft Ads', s: 'soon' }, { n: 'Amazon Ads', s: 'soon' },
];

/**
 * DRAFT pricing, proposed Dec 1 2026 and NOT yet approved by the owner. Numbers live here only.
 * Set SHOW_PLANS to false to hide the whole section. `workspaces` drives the per-workspace figure.
 */
export const SHOW_PLANS = true;
export const PLANS = [
  { key: 'trial', monthly: 0, workspaces: 1, seats: 1, platforms: 2, credits: 20, featured: false },
  { key: 'starter', monthly: 900, workspaces: 3, seats: 2, platforms: 3, credits: 100, featured: false },
  { key: 'growth', monthly: 1500, workspaces: 5, seats: 3, platforms: 5, credits: 250, featured: false },
  { key: 'agency', monthly: 2500, workspaces: 10, seats: 5, platforms: 5, credits: 500, featured: true },
  { key: 'pro', monthly: 5500, workspaces: 30, seats: 15, platforms: 5, credits: 1500, featured: false },
  { key: 'enterprise', monthly: null as number | null, workspaces: null as number | null, seats: null as number | null, platforms: 5, credits: 5000, featured: false },
];
export const EXTRA_WORKSPACE = 150;
/** Annual = pay 10 months, get 12. */
export const ANNUAL_MONTHS = 10;
export const CURRENCY: Record<Lang, string> = { en: 'EGP', ar: 'ج.م' };

/** Every claim below is something the product does today, or is marked as coming soon. No stats, no testimonials. */
export const COPY: Record<Lang, LandingCopy> = {
  ar: {
    dir: 'rtl', switchTo: 'English', signIn: 'تسجيل الدخول', createAccount: 'إنشاء حساب', demo: 'للمعلومات أكثر، تواصل معنا على واتساب', seeHow: 'اكتشف الخدمات',
    navStory: 'الخدمات', navPlans: 'الخطط', navFeatures: 'المزايا',
    eyebrow: 'لوكالات الإعلانات التي تدير حملات على أكثر من منصة',
    heroTitle: 'ابنِ قرارك على أرقام ثابتة.',
    heroTag: 'الأرقام تقترح. وأنت تقرّر.',
    heroSub: 'قرارات يجمع بيانات حملات عملائك من منصات الإعلانات في مكان واحد، ويُظهر مصدر كل رقم، والمُحسِّن يحسب التوزيع المقترح للميزانية. لا يتغير شيء في حملاتك دون موافقتك.',
    filmAlt: 'فيديو توضيحي بأرقام تجريبية: من أرقام متفرقة في كل منصة إلى لوحة واحدة تقترح وأنت توافق', filmSrc: '/media/qarrarat-hero.mp4', filmPoster: '/media/qarrarat-hero-poster.jpg', platformsLabel: 'يتصل بـ', readyLabel: 'جاهز للربط', soonRowLabel: 'قريبًا', sampleNote: 'رسم توضيحي بأرقام تجريبية', chartTitle: 'الإنفاق حسب المنصة (تجريبي)',
    servicesTitle: 'ماذا تقدم قرارات لوكالتك؟',
    servicesLead: 'خدمة واحدة تغطي دورة العمل كاملة: من جمع الأرقام إلى القرار الذي تدافع عنه أمام عميلك.',
    services: [
      { k: '١', t: 'لوحة واحدة لكل منصاتك', d: 'تقارير Meta وGoogle وTikTok وSnapchat وX في شاشة واحدة، بأرقامها وعملاتها الأصلية، مع فحص جودة البيانات قبل عرض أي رقم.' },
      { k: '٢', t: 'مساحة مستقلة لكل عميل', d: 'كل عميل له مساحته: حساباته الإعلانية وتقاريره وفريقه. تبدّل بين العملاء بنقرة، وتتبعك الصفحات كلها.' },
      { k: '٣', t: 'مُحسِّن ميزانية يشرح نفسه', d: 'يقترح توزيع الميزانية بالحساب على أرقام مسجّلة ويُظهر الدليل خلف كل اقتراح. لا يتغير شيء في حملاتك دون موافقتك.' },
      { k: '٤', t: 'تقارير عملاء بهوية وكالتك', d: 'رابط قراءة فقط وملف PDF باسم وكالتك يرويان القصة خلف كل رقم، وتلغي الوصول متى شئت.' },
      { k: '٥', t: 'دعم مباشر من فريق قرارات', d: 'تواصل معنا على واتساب عند الحاجة، واقترح الميزات التي تريدها من نموذج الاقتراحات بالأسفل.' },
    ],
    suggestTitle: 'اقترح ميزة جديدة',
    suggestLead: 'ما الذي تحتاجه وكالتك ولا تجده في المنصة؟ اقتراحك يصل إلى فريق قرارات مباشرة.',
    suggestName: 'اسمك (اختياري)', suggestEmail: 'بريدك الإلكتروني (اختياري، لنرد عليك)', suggestMessage: 'اكتب اقتراحك هنا…',
    suggestSend: 'أرسل الاقتراح', suggestSending: 'جارٍ الإرسال…', suggestThanks: 'وصلنا اقتراحك. شكرًا لك.',
    suggestError: 'اكتب اقتراحًا من 10 أحرف على الأقل، وحاول مرة أخرى.',
    stepsTitle: 'من أرقام مبعثرة إلى قرار واضح',
    steps: [
      { t: 'اربط', d: 'سجّل الدخول إلى كل منصة إعلانية بحسابها الرسمي. أدلة داخل التطبيق ترشدك في كل خطوة.' },
      { t: 'شاهد', d: 'تصل التقارير من كل المنصات إلى لوحة واحدة لكل عميل، مع فحص جودة البيانات قبل عرض أي رقم.' },
      { t: 'قرّر', d: 'يحسب المُحسِّن توزيع الميزانية بالكود، ويشرحه مساعد ذكاء اصطناعي تتحكم فيه، وأنت من يوافق.' },
    ],
    featuresTitle: 'كل ما تحتاجه الوكالة لتبني قرارها',
    featuresSub: 'مصمم لطريقة عمل الوكالات: عملاء كثيرون، ومنصات كثيرة، وأرقام عليك أن تدافع عنها.',
    features: [
      { icon: 'layers', t: 'تقارير موحّدة', d: 'خمس منصات في لوحة واحدة. تبقى الإجماليات بكل عملة ولا تُحوَّل بصمت.' },
      { icon: 'workspace', t: 'مساحة لكل عميل', d: 'مساحة عمل مستقلة لكل عميل. بدّل العميل بنقرة وتتبعه كل الصفحات.' },
      { icon: 'link', t: 'رابط تقرير للعميل', d: 'أرسل تقريرًا بهوية العميل للقراءة فقط. ألغِه متى شئت، واطبعه كملف PDF.' },
      { icon: 'engine', t: 'محرك بحوث العمليات', d: 'توزيع الميزانية يحسبه مُحسِّن لا روبوت دردشة. حساب عشري دقيق على أرقام مسجّلة.' },
      { icon: 'tag', t: 'دليل خلف كل رقم', d: 'كل رقم موسوم ACTUAL أو EXPECTED أو SCENARIO مع مصدره، لتدافع عنه أمام العميل.' },
      { icon: 'gate', t: 'بوابة جودة البيانات', d: 'البيانات الناقصة أو المتعارضة يُشار إليها وتُحجَب، ولا تُملأ بأصفار.' },
      { icon: 'team', t: 'أدوار الفريق', d: 'ادعُ فريقك: مدير ومحلل ومشاهد، وحدّد لكل شخص العملاء الذين يراهم.' },
      { icon: 'looker', t: 'موصّل Looker Studio', d: 'اسحب الأرقام نفسها إلى التقارير التي يعرفها عملاؤك.' },
    ],
    engineTitle: 'نصيحة ميزانية تستطيع أن تعرض حسابها',
    engineText: 'المُحسِّن، لا روبوت الدردشة، هو من يحسب التوزيع. وكل رقم يحمل وسمًا يوضح نوعه.',
    engineBullets: [
      'حساب عشري دقيق على أرقام مسجّلة',
      'الذكاء الاصطناعي يشرح النتيجة ولا يختلق أرقامًا',
      'اقتراحات فقط. لا يتغير شيء في حملاتك دون موافقتك',
    ],
    badges: { actual: 'ACTUAL: أبلغت عنه المنصة', expected: 'EXPECTED: مُقدَّر من الفعلي', scenario: 'SCENARIO: سيناريو تضعه أنت' },
    scenesTitle: 'الفرق بعد الاشتراك',
    scenesLead: 'نفس فكرة الفيلم بالأعلى، على كل جزء من يومك.',
    scenes: [
      { img: 'unify', t: 'من ملفات مبعثرة إلى لوحة واحدة', d: 'كل منصاتك في شاشة واحدة بأرقام مسجّلة.' },
      { img: 'workspaces', t: 'كل عميل في مساحته', d: 'مساحة مستقلة لكل عميل: حساباته وتقاريره وفريقه.' },
      { img: 'optimizer', t: 'من تخمين إلى اقتراح محسوب', d: 'المُحسِّن يقترح التوزيع، وأنت تعتمد.' },
      { img: 'report', t: 'تقرير يشرح نفسه لعميلك', d: 'رابط وPDF بهويتك يرويان القصة خلف كل رقم.' },
    ],
    trustTitle: 'مبني لتثق به',
    trust: [
      { icon: 'shield', t: 'اقتراحات فقط', d: 'لا تعدّل قرارات حملاتك ولا تنفق مالك.' },
      { icon: 'null', t: 'لا أصفار مزيفة', d: 'البيانات الناقصة تظهر «غير متاح» وليس 0.' },
      { icon: 'key', t: 'الذكاء الاصطناعي يشرح فقط', d: 'الأرقام من المُحسِّن، والذكاء الاصطناعي لا يختلقها.' },
      { icon: 'plug', t: 'تسجيل دخول رسمي فقط', d: 'تُربط الحسابات عبر تسجيل الدخول الرسمي لكل منصة، ويمكنك فصلها في أي وقت.' },
    ],
    plansTitle: 'الخطط',
    plansLead: 'تتدرج الخطط بعدد العملاء الذين تديرهم. اختر الخطة التي تناسب حجم وكالتك اليوم، وانتقل لما بعدها عندما تكبر.',
    monthly: 'شهريًا', yearly: 'سنويًا', perMonth: 'في الشهر', perYear: 'في السنة', yearlyHint: 'ادفع 10 أشهر واحصل على 12',
    perWorkspace: 'تقريبًا لكل مساحة عميل في الشهر', from: 'ابتداءً من', custom: 'سعر مخصص، عقد سنوي', soonLabel: 'قريبًا',
    extraWs: 'مساحة عميل إضافية',
    usageTitle: 'كم تستفيد من كل خطة؟',
    usage: 'القيمة تُقاس بعدد العملاء الذين تديرهم من مكان واحد. كلما زاد العدد انخفضت تكلفة المساحة الواحدة.',
    choosePlan: 'اختر الخطة', contactPlan: 'تواصل معنا', signUp: 'إنشاء حساب',
    mostChosen: 'الأكثر اختيارًا', allPlans: 'شوف كل الخطط والمقارنة كاملة',
    plans: [
      { name: 'ابدأ مجانًا', who: '3 أيام تجربة قبل الاشتراك.', gives: ['مساحة عميل واحدة', 'منصتان إعلانيتان', '20 رصيد ذكاء اصطناعي', '5 حسابات إعلانية'] },
      { name: 'Starter', who: 'وكالة صغيرة تبدأ مع أول عملائها.', gives: ['3 مساحات عملاء', '3 منصات إعلانية', '100 رصيد ذكاء اصطناعي شهريًا', 'لوحة موحّدة ودليل خلف كل رقم', 'مقعدان للفريق'] },
      { name: 'Growth', who: 'وكالة في مرحلة النمو: عملاء أكثر ومساحات أوسع من غير تعقيد.', gives: ['5 مساحات عملاء', '5 منصات إعلانية', '250 رصيد ذكاء اصطناعي شهريًا', 'لوحة موحّدة ودليل خلف كل رقم', '3 مقاعد للفريق'] },
      { name: 'Agency', who: 'وكالة تدير عدة عملاء وتقدّم لهم تقارير.', gives: ['10 مساحات عملاء', 'المنصات الخمس', '500 رصيد ذكاء اصطناعي شهريًا', 'المُحسِّن الكامل لتوزيع الميزانية', 'رابط تقرير للعميل وملف PDF بهويته', '5 مقاعد للفريق'] },
      { name: 'Pro', who: 'وكالة كبيرة بعملاء وفريق أكبر.', gives: ['30 مساحة عملاء', '1500 رصيد ذكاء اصطناعي شهريًا', 'كل ما في Agency', '15 مقعدًا للفريق'] },
      { name: 'Enterprise', who: 'مؤسسات واحتياجات خاصة.', gives: ['عدد مخصص من العملاء', 'رصيد ذكاء اصطناعي يُتفق عليه', 'اتفاق على نطاق الخدمة'] },
    ],
    finalTitle: 'جاهز لتبني قرارك على أرقام ثابتة؟',
    finalSub: 'تحدث معنا على واتساب لتشاهد المنصة على حساباتك، أو سجّل الدخول وابدأ.',
    footer: 'قرارات. الأرقام مبلَّغ عنها من المنصات وليست أرباحًا.',
    footAbout: 'قرارات بيجمع بيانات حملاتك من كل المنصات في مكان واحد، ويوريك وين بيضيع الميزانية — عشان تقرر على أرقام مش إحساس.',
    footNav: 'روابط سريعة', footPlatforms: 'المنصات المدعومة', footContact: 'تواصل معنا',
    footWhatsapp: 'كلمنا على واتساب', footRights: '© 2026 قرارات. كل الحقوق محفوظة.',
    consentText: 'نود أن نعدّ الزيارات والنقرات وعمق التمرير في هذه الصفحة لتحسينها. يُخزَّن لذلك رقم عشوائي في متصفحك. لا نخزّن اسمك ولا بريدك ولا عنوان IP في هذه الإحصائيات. ويمكنك سحب موافقتك في أي وقت.',
    consentYes: 'موافق', consentNo: 'لا شكرًا', privacyLink: 'الخصوصية وإعدادات التتبع', termsLink: 'شروط الاستخدام',
  },
  en: {
    dir: 'ltr', switchTo: 'العربية', signIn: 'Sign in', createAccount: 'Create account', demo: 'For more information, chat with us on WhatsApp', seeHow: 'See the services',
    navStory: 'Services', navPlans: 'Plans', navFeatures: 'Features',
    eyebrow: 'For agencies running ads on more than one platform',
    heroTitle: 'Build your decision on solid numbers.',
    heroTag: 'Numbers suggest. You decide.',
    heroSub: 'Qarrarat brings your clients\' campaign data from the ad platforms into one place, shows where each number came from, and has an optimizer compute the suggested budget split. Nothing changes in your campaigns without your approval.',
    filmAlt: 'Illustrative film with sample numbers: from scattered numbers on every platform to one dashboard that suggests while you approve', filmSrc: '/media/qarrarat-hero-en.mp4', filmPoster: '/media/qarrarat-hero-en-poster.jpg', platformsLabel: 'Connects to', readyLabel: 'Ready to connect', soonRowLabel: 'Coming soon', sampleNote: 'Illustrative chart with sample numbers', chartTitle: 'Spend by platform (sample)',
    servicesTitle: 'What Qarrarat does for your agency',
    servicesLead: 'One service covers the whole work cycle: from gathering the numbers to a decision you can defend in front of your client.',
    services: [
      { k: '1', t: 'One dashboard for every platform', d: 'Reports from Meta, Google, TikTok, Snapchat and X on one screen, in their original numbers and currencies, with data-quality checks before any figure is shown.' },
      { k: '2', t: 'A separate workspace per client', d: 'Every client gets their own space: ad accounts, reports and team. Switch between clients in one click and every page follows.' },
      { k: '3', t: 'A budget optimizer that shows its work', d: 'It computes the suggested split from recorded numbers and shows the evidence behind every suggestion. Nothing in your campaigns changes without your approval.' },
      { k: '4', t: 'Client reports in your agency\'s branding', d: 'A read-only link and a PDF carrying your agency\'s name tell the story behind every number. Revoke access any time.' },
      { k: '5', t: 'Direct support from the Qarrarat team', d: 'Reach us on WhatsApp when you need us, and suggest the features you want through the form below.' },
    ],
    suggestTitle: 'Suggest a feature',
    suggestLead: 'What does your agency need that the platform does not have? Your suggestion reaches the Qarrarat team directly.',
    suggestName: 'Your name (optional)', suggestEmail: 'Your email (optional, so we can reply)', suggestMessage: 'Write your suggestion here…',
    suggestSend: 'Send suggestion', suggestSending: 'Sending…', suggestThanks: 'Your suggestion reached us. Thank you.',
    suggestError: 'Please write a suggestion of at least 10 characters and try again.',
    stepsTitle: 'From scattered numbers to a clear decision',
    steps: [
      { t: 'Connect', d: 'Sign in to each ad platform with its official login. In-app guides walk you through every step.' },
      { t: 'See', d: 'Reports from every platform land in one dashboard per client, with data-quality checks before anything is shown.' },
      { t: 'Decide', d: 'An optimizer computes budget splits in code. An AI assistant you control can explain them. You approve what happens next.' },
    ],
    featuresTitle: 'Everything an agency needs to build a decision',
    featuresSub: 'Built around how agencies actually work: many clients, many platforms, and numbers you have to defend.',
    features: [
      { icon: 'layers', t: 'Unified reporting', d: 'Five platforms in one dashboard. Totals stay per currency and are never silently converted.' },
      { icon: 'workspace', t: 'Client workspaces', d: 'One workspace per client. Switch client in one click and every page follows.' },
      { icon: 'link', t: 'Client report link', d: 'Send a read-only report with the client\'s branding. Revoke it any time. Print it as a PDF.' },
      { icon: 'engine', t: 'Operations research engine', d: 'Budget allocation solved by an optimizer, not guessed by a chatbot. Exact decimal math on recorded figures.' },
      { icon: 'tag', t: 'Evidence on every number', d: 'Figures are labeled ACTUAL, EXPECTED or SCENARIO, with their source, so you can defend them to a client.' },
      { icon: 'gate', t: 'Data-quality gate', d: 'Missing or conflicting data is flagged and held back. It is never filled with zeros.' },
      { icon: 'team', t: 'Team roles', d: 'Invite your team as Manager, Analyst or Viewer, and choose which clients each person sees.' },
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
    scenesTitle: 'What changes after you subscribe',
    scenesLead: 'The same idea as the film above, for each part of your day.',
    scenes: [
      { img: 'unify', t: 'From scattered files to one board', d: 'Every platform on one screen, with recorded numbers.' },
      { img: 'workspaces', t: 'Each client in their own space', d: 'A separate workspace per client: accounts, reports and team.' },
      { img: 'optimizer', t: 'From guessing to a computed suggestion', d: 'The optimizer suggests the split. You approve.' },
      { img: 'report', t: 'A report that explains itself', d: 'A link and a PDF with your branding tell the story behind every number.' },
    ],
    trustTitle: 'Built to be trusted',
    trust: [
      { icon: 'shield', t: 'Suggestions only', d: 'It never edits your campaigns or spends your money.' },
      { icon: 'null', t: 'No fake zeros', d: 'Missing data shows as "not available", never as 0.' },
      { icon: 'key', t: 'The AI only explains', d: 'The numbers come from the optimizer. The AI does not make them up.' },
      { icon: 'plug', t: 'Official logins only', d: 'Ad accounts connect through each platform\'s own login. Disconnect any time.' },
    ],
    plansTitle: 'Plans',
    plansLead: 'Plans step up with the number of clients you manage. Pick the one that fits your agency today and move up when you grow.',
    monthly: 'Monthly', yearly: 'Yearly', perMonth: 'per month', perYear: 'per year', yearlyHint: 'Pay 10 months, get 12',
    perWorkspace: 'about per client workspace per month', from: 'From', custom: 'Custom price, annual contract', soonLabel: 'Soon',
    extraWs: 'extra client workspace',
    usageTitle: 'How much do you get from each plan?',
    usage: 'Value is measured in how many clients you run from one place. The more you manage, the lower the cost of each workspace.',
    choosePlan: 'Choose this plan', contactPlan: 'Contact us', signUp: 'Create account',
    mostChosen: 'Most chosen', allPlans: 'See every plan and the full comparison',
    plans: [
      { name: 'Start free', who: '3 days to try it before subscribing.', gives: ['1 client workspace', '2 ad platforms', '20 AI credits', '5 ad accounts'] },
      { name: 'Starter', who: 'A small agency starting with its first clients.', gives: ['3 client workspaces', '3 ad platforms', '100 AI credits per month', 'Unified dashboard and evidence on every number', '2 team seats'] },
      { name: 'Growth', who: 'An agency growing: more clients and wider workspaces without extra complexity.', gives: ['5 client workspaces', '5 ad platforms', '250 AI credits per month', 'Unified dashboard and evidence on every number', '3 team seats'] },
      { name: 'Agency', who: 'An agency running several clients and reporting to them.', gives: ['10 client workspaces', 'All five platforms', '500 AI credits per month', 'Full budget optimizer', 'Client report link and PDF with their branding', '5 team seats'] },
      { name: 'Pro', who: 'A larger agency with more clients and a bigger team.', gives: ['30 client workspaces', '1500 AI credits per month', 'Everything in Agency', '15 team seats'] },
      { name: 'Enterprise', who: 'Organizations with special needs.', gives: ['Custom number of clients', 'AI credits agreed with you', 'Agreed scope of service'] },
    ],
    finalTitle: 'Ready to build your decision on solid numbers?',
    finalSub: 'Talk to us on WhatsApp to see it on your own accounts, or sign in and start.',
    footer: 'Qarrarat. Figures are platform-reported, not profit.',
    footAbout: 'Qarrarat brings your campaign data from every platform into one place and shows you where the budget leaks, so you decide on numbers, not hunches.',
    footNav: 'Quick links', footPlatforms: 'Platforms', footContact: 'Contact',
    footWhatsapp: 'Message us on WhatsApp', footRights: '© 2026 Qarrarat. All rights reserved.',
    consentText: 'We would like to count visits, clicks and scroll depth on this page to improve it. This stores a random ID in your browser. We do not store your name, email or IP address in these statistics. You can withdraw any time.',
    consentYes: 'Allow', consentNo: 'No thanks', privacyLink: 'Privacy and tracking settings', termsLink: 'Terms of use',
  },
};
