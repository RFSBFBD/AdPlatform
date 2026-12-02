export type Lang = 'en' | 'ar';

export interface Item { t: string; d: string; }
export interface Feature extends Item { icon: string; }
export interface Chapter { k: string; t: string; d: string; }
export interface PlanText { name: string; who: string; gives: string[]; soon?: string[]; }

export interface LandingCopy {
  dir: 'ltr' | 'rtl';
  switchTo: string; signIn: string; demo: string; seeHow: string;
  navStory: string; navPlans: string; navFeatures: string;
  eyebrow: string; heroTitle: string; heroTag: string; heroSub: string;
  filmAlt: string; platformsLabel: string; readyLabel: string; soonRowLabel: string; brandNote: string; sampleNote: string; chartTitle: string;
  storyTitle: string; storyLead: string; chapters: Chapter[];
  stepsTitle: string; steps: Item[];
  featuresTitle: string; featuresSub: string; features: Feature[];
  scenesTitle: string; scenesLead: string; scenes: (Item & { img: string })[];
  engineTitle: string; engineText: string; engineBullets: string[];
  badges: { actual: string; expected: string; scenario: string };
  trustTitle: string; trust: (Item & { icon: string })[];
  plansTitle: string; plansLead: string; draftNote: string;
  monthly: string; yearly: string; perMonth: string; perYear: string; yearlyHint: string;
  perWorkspace: string; from: string; custom: string; soonLabel: string; extraWs: string;
  usageTitle: string; usage: string; plans: PlanText[];
  choosePlan: string; contactPlan: string; signUp: string;
  finalTitle: string; finalSub: string; footer: string;
  consentText: string; consentYes: string; consentNo: string; privacyLink: string;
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
  { key: 'starter', monthly: 900, workspaces: 3, featured: false },
  { key: 'agency', monthly: 2500, workspaces: 10, featured: true },
  { key: 'pro', monthly: 5500, workspaces: 30, featured: false },
  { key: 'enterprise', monthly: null as number | null, workspaces: null as number | null, featured: false },
];
export const EXTRA_WORKSPACE = 150;
/** Annual = pay 10 months, get 12. */
export const ANNUAL_MONTHS = 10;
export const CURRENCY: Record<Lang, string> = { en: 'EGP', ar: 'ج.م' };

/** Every claim below is something the product does today, or is marked as coming soon. No stats, no testimonials. */
export const COPY: Record<Lang, LandingCopy> = {
  ar: {
    dir: 'rtl', switchTo: 'English', signIn: 'تسجيل الدخول', demo: 'للمعلومات أكثر، تواصل معنا على واتساب', seeHow: 'اكتشف الحكاية',
    navStory: 'الحكاية', navPlans: 'الخطط', navFeatures: 'المزايا',
    eyebrow: 'لوكالات الإعلانات التي تدير حملات على أكثر من منصة',
    heroTitle: 'ابنِ قرارك على أرقام ثابتة.',
    heroTag: 'الأرقام تقترح. وأنت تقرّر.',
    heroSub: 'قرارات يجمع بيانات حملات عملائك من منصات الإعلانات في مكان واحد، ويُظهر مصدر كل رقم، والمُحسِّن يحسب التوزيع المقترح للميزانية. لا يتغير شيء في حملاتك دون موافقتك.',
    filmAlt: 'فيديو توضيحي بأرقام تجريبية: من أرقام متفرقة في كل منصة إلى لوحة واحدة تقترح وأنت توافق', platformsLabel: 'يتصل بـ', readyLabel: 'جاهز للربط', soonRowLabel: 'قريبًا', brandNote: 'أسماء المنصات لأصحابها، وذكرها لا يعني شراكة أو اعتمادًا منها.', sampleNote: 'رسم توضيحي بأرقام تجريبية', chartTitle: 'الإنفاق حسب المنصة (تجريبي)',
    storyTitle: 'حكاية الاسم',
    storyLead: 'اخترنا لمنتجنا اسمًا واحدًا لأنه يلخّص عمل الوكالة كله: قرارات.',
    chapters: [
      { k: '١', t: 'قرارات، لا تقارير', d: 'كل أسبوع تتخذ الوكالة عشرات القرارات: أين نضع الميزانية، وما الذي نوقفه، ومن نخبر. التقارير وحدها لا تكفي. المطلوب رقم صحيح يُبنى عليه القرار.' },
      { k: '٢', t: 'ألفان قائمان', d: 'في كلمة «قرارات» ألفان، وهما أطول حرفين وأكثرهما استقامة: عمودان قائمان. هذا ما نريده لأرقامك: ثابتة، لها مصدر، ولا تتغير بتغيّر المزاج. وهما أيضًا يشبهان أعمدة المخطط البياني.' },
      { k: '٣', t: 'نقطة تغيّر المعنى', d: 'في العربية نقطة واحدة تحوّل حرفًا إلى حرف آخر. وفي الإعلانات قرار واحد يغيّر النتيجة كلها. في اسمنا أربع نقاط، لكل واحدة منها وزنها.' },
      { k: '٤', t: 'القرار قرارك', d: 'نحسب ونقترح ونُظهر الدليل، وأنت من يوافق. لا نعدّل حملاتك ولا ننفق مالك. المنتج يخدم حكمك ولا يحل محله.' },
    ],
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
    draftNote: 'أسعار مبدئية قيد الاعتماد. قد تتغير قبل الإطلاق.',
    monthly: 'شهريًا', yearly: 'سنويًا', perMonth: 'في الشهر', perYear: 'في السنة', yearlyHint: 'ادفع 10 أشهر واحصل على 12',
    perWorkspace: 'تقريبًا لكل مساحة عميل في الشهر', from: 'ابتداءً من', custom: 'سعر مخصص، عقد سنوي', soonLabel: 'قريبًا',
    extraWs: 'مساحة عميل إضافية',
    usageTitle: 'كم تستفيد من كل خطة؟',
    usage: 'القيمة تُقاس بعدد العملاء الذين تديرهم من مكان واحد. كلما زاد العدد انخفضت تكلفة المساحة الواحدة.',
    choosePlan: 'اختر الخطة', contactPlan: 'تواصل معنا', signUp: 'إنشاء حساب',
    plans: [
      { name: 'Starter', who: 'وكالة صغيرة تبدأ مع أول عملائها.', gives: ['3 مساحات عملاء', 'مقعدان للفريق', '3 منصات إعلانية', 'لوحة موحّدة ودليل خلف كل رقم'] },
      { name: 'Agency', who: 'وكالة تدير عدة عملاء وتقدّم لهم تقارير.', gives: ['10 مساحات عملاء', '5 مقاعد للفريق', 'المنصات الخمس', 'المُحسِّن الكامل لتوزيع الميزانية', 'رابط تقرير للعميل وملف PDF بهويته'] },
      { name: 'Pro', who: 'وكالة كبيرة بعملاء وفريق أكبر.', gives: ['30 مساحة عملاء', '15 مقعدًا للفريق', 'كل ما في Agency'], soon: ['اعتماد الاقتراحات داخل الفريق', 'تنبيهات', 'تقرير شهري بالذكاء الاصطناعي'] },
      { name: 'Enterprise', who: 'مؤسسات واحتياجات خاصة.', gives: ['عدد مخصص من العملاء والمقاعد', 'اتفاق على نطاق الخدمة'] },
    ],
    finalTitle: 'جاهز لتبني قرارك على أرقام ثابتة؟',
    finalSub: 'تحدث معنا على واتساب لتشاهد المنصة على حساباتك، أو سجّل الدخول وابدأ.',
    footer: 'قرارات. الأرقام مبلَّغ عنها من المنصات وليست أرباحًا.',
    consentText: 'نود أن نعدّ الزيارات والنقرات وعمق التمرير في هذه الصفحة لتحسينها. يُخزَّن لذلك رقم عشوائي في متصفحك. لا نخزّن اسمك ولا بريدك ولا عنوان IP في هذه الإحصائيات. ويمكنك سحب موافقتك في أي وقت.',
    consentYes: 'موافق', consentNo: 'لا شكرًا', privacyLink: 'الخصوصية وإعدادات التتبع',
  },
  en: {
    dir: 'ltr', switchTo: 'العربية', signIn: 'Sign in', demo: 'For more information, chat with us on WhatsApp', seeHow: 'Read the story',
    navStory: 'Story', navPlans: 'Plans', navFeatures: 'Features',
    eyebrow: 'For agencies running ads on more than one platform',
    heroTitle: 'Build your decision on solid numbers.',
    heroTag: 'Numbers suggest. You decide.',
    heroSub: 'Qarrarat brings your clients\' campaign data from the ad platforms into one place, shows where each number came from, and has an optimizer compute the suggested budget split. Nothing changes in your campaigns without your approval.',
    filmAlt: 'Illustrative film with sample numbers: from scattered numbers on every platform to one dashboard that suggests while you approve', platformsLabel: 'Connects to', readyLabel: 'Ready to connect', soonRowLabel: 'Coming soon', brandNote: 'Platform names belong to their owners. Naming them does not imply partnership or endorsement.', sampleNote: 'Illustrative chart with sample numbers', chartTitle: 'Spend by platform (sample)',
    storyTitle: 'The story of the name',
    storyLead: 'We gave the product one name because it sums up an agency\'s whole job: decisions. In Arabic, قرارات.',
    chapters: [
      { k: '1', t: 'Decisions, not reports', d: 'Every week an agency makes dozens of calls: where the budget goes, what to pause, who to tell. Reports alone are not enough. You need a correct number to build the decision on.' },
      { k: '2', t: 'Two upright strokes', d: 'The Arabic word has two alefs, the tallest and straightest letters in it: two upright columns. That is what we want for your numbers: steady, sourced, unmoved by mood. They also look like the bars of a chart.' },
      { k: '3', t: 'A dot changes the meaning', d: 'In Arabic a single dot turns one letter into another. In advertising a single decision changes the whole result. The name has four dots, and each one carries weight.' },
      { k: '4', t: 'The decision is yours', d: 'We calculate, suggest and show the evidence. You approve. We never edit your campaigns or spend your money. The product serves your judgment and does not replace it.' },
    ],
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
    draftNote: 'Draft prices, pending approval. They may change before launch.',
    monthly: 'Monthly', yearly: 'Yearly', perMonth: 'per month', perYear: 'per year', yearlyHint: 'Pay 10 months, get 12',
    perWorkspace: 'about per client workspace per month', from: 'From', custom: 'Custom price, annual contract', soonLabel: 'Soon',
    extraWs: 'extra client workspace',
    usageTitle: 'How much do you get from each plan?',
    usage: 'Value is measured in how many clients you run from one place. The more you manage, the lower the cost of each workspace.',
    choosePlan: 'Choose this plan', contactPlan: 'Contact us', signUp: 'Create account',
    plans: [
      { name: 'Starter', who: 'A small agency starting with its first clients.', gives: ['3 client workspaces', '2 team seats', '3 ad platforms', 'Unified dashboard and evidence on every number'] },
      { name: 'Agency', who: 'An agency running several clients and reporting to them.', gives: ['10 client workspaces', '5 team seats', 'All five platforms', 'Full budget optimizer', 'Client report link and PDF with their branding'] },
      { name: 'Pro', who: 'A larger agency with more clients and a bigger team.', gives: ['30 client workspaces', '15 team seats', 'Everything in Agency'], soon: ['Team approval of suggestions', 'Alerts', 'Monthly AI report'] },
      { name: 'Enterprise', who: 'Organizations with special needs.', gives: ['Custom number of clients and seats', 'Agreed scope of service'] },
    ],
    finalTitle: 'Ready to build your decision on solid numbers?',
    finalSub: 'Talk to us on WhatsApp to see it on your own accounts, or sign in and start.',
    footer: 'Qarrarat. Figures are platform-reported, not profit.',
    consentText: 'We would like to count visits, clicks and scroll depth on this page to improve it. This stores a random ID in your browser. We do not store your name, email or IP address in these statistics. You can withdraw any time.',
    consentYes: 'Allow', consentNo: 'No thanks', privacyLink: 'Privacy and tracking settings',
  },
};
