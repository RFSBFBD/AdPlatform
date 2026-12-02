export type Lang = 'en' | 'ar';

/** Set to a real contact link (form, WhatsApp or mailto) to show the "Request a demo" button. Empty hides it. */
export const DEMO_CONTACT_URL = '';

export interface LandingCopy {
  dir: 'ltr' | 'rtl';
  switchTo: string;
  signIn: string;
  demo: string;
  heroTitle: string;
  heroSub: string;
  platformsLabel: string;
  problemTitle: string;
  problems: { t: string; d: string }[];
  stepsTitle: string;
  steps: { t: string; d: string }[];
  featuresTitle: string;
  features: { t: string; d: string }[];
  trustTitle: string;
  trust: string[];
  forTitle: string;
  forText: string;
  finalTitle: string;
  finalSub: string;
  footer: string;
  consentText: string;
  consentYes: string;
  privacyLink: string;
  consentNo: string;
}

export const PLATFORM_NAMES = ['Meta (Facebook + Instagram)', 'Google Ads', 'TikTok Ads', 'Snapchat Ads', 'X Ads'];

export const COPY: Record<Lang, LandingCopy> = {
  en: {
    dir: 'ltr', switchTo: 'العربية', signIn: 'Sign in', demo: 'Request a demo',
    heroTitle: 'One place to see every client\'s ad results, and decide where the budget goes.',
    heroSub: 'AdPlatform pulls campaign data from Meta, Google, TikTok, Snapchat and X into one view, then uses exact math (operations research) to suggest budget moves. Every number shows where it came from. Nothing runs on your campaigns without you.',
    platformsLabel: 'Connects to',
    problemTitle: 'Why agencies lose hours every week',
    problems: [
      { t: 'Five dashboards, five definitions', d: 'Spend and conversions mean different things on each platform, and spreadsheets hide the differences.' },
      { t: 'Budget calls made on gut feeling', d: 'Moving money between channels is guesswork when nobody can show the working.' },
      { t: 'Reports that take half a day', d: 'Copying numbers per client into slides, then explaining why they don\'t match the platform.' },
    ],
    stepsTitle: 'How it works',
    steps: [
      { t: 'Connect', d: 'Sign in to each ad platform with its official login. Guides inside the app show each step.' },
      { t: 'See', d: 'Reports from all platforms land in one dashboard, per client, with data-quality checks first.' },
      { t: 'Decide', d: 'The optimizer computes budget splits in code. An AI assistant you control can explain them. You approve.' },
    ],
    featuresTitle: 'What you get',
    features: [
      { t: 'Unified reporting', d: 'Meta, Google, TikTok, Snapchat and X in one dashboard. Totals stay per currency and are never silently converted.' },
      { t: 'Client workspaces', d: 'One workspace per client. Switch client in one click and every page follows.' },
      { t: 'Client report link', d: 'Send a read-only, branded report link. Revoke it any time. Print it as a PDF.' },
      { t: 'Operations research engine', d: 'Budget allocation solved by an optimizer, not guessed by a chatbot. Exact decimal math on recorded figures.' },
      { t: 'Evidence on every number', d: 'Figures are labeled ACTUAL, EXPECTED or SCENARIO, with their source, so you can defend them to a client.' },
      { t: 'Data-quality gate', d: 'Missing or conflicting data is flagged and held back, not filled with zeros.' },
      { t: 'Team roles', d: 'Owner, Admin, Analyst and Viewer, with the owner protected from removal.' },
      { t: 'Looker Studio connector', d: 'Pull the same numbers into the reports your clients already know.' },
    ],
    trustTitle: 'Built to be trusted',
    trust: [
      'Suggestions only. AdPlatform never changes your campaigns or spends your money.',
      'Missing data shows as "not available", never as zero.',
      'Your AI key stays yours. The AI explains the optimizer\'s result; it does not make up numbers.',
      'Ad-account connections use each platform\'s official login. You can disconnect any time.',
    ],
    forTitle: 'Made for agencies',
    forText: 'If you run ads for several clients across more than one platform, AdPlatform replaces the spreadsheet in the middle: one place to see results, explain them and decide the next budget move.',
    finalTitle: 'See it on your own accounts',
    finalSub: 'Tell us how many clients and platforms you manage and we will walk you through it.',
    footer: 'AdPlatform. Platform-reported figures, not profit.',
    consentText: 'We would like to count visits, clicks and scroll depth on this page to improve it. This stores a random ID in your browser. We do not store your name, email or IP address in these statistics. You can withdraw any time.',
    privacyLink: 'Privacy and tracking settings',
    consentYes: 'Allow',
    consentNo: 'No thanks',
  },
  ar: {
    dir: 'rtl', switchTo: 'English', signIn: 'تسجيل الدخول', demo: 'اطلب عرضًا تجريبيًا',
    heroTitle: 'مكان واحد تشوف فيه نتائج إعلانات كل عميل، وتقرر الميزانية تروح فين.',
    heroSub: 'AdPlatform بيجمع بيانات الحملات من Meta وGoogle وTikTok وSnapchat وX في شاشة واحدة، وبعدين بيحسب بالرياضيات الدقيقة (بحوث العمليات) اقتراحات توزيع الميزانية. كل رقم معاه مصدره. ومفيش حاجة بتتنفذ على حملاتك من غير موافقتك.',
    platformsLabel: 'بيتوصل بـ',
    problemTitle: 'ليه الوكالات بتضيع ساعات كل أسبوع',
    problems: [
      { t: 'خمس داشبوردات وخمس تعريفات', d: 'الصرف والتحويلات معناها بيختلف من منصة للتانية، والإكسل بيخبي الفرق.' },
      { t: 'قرارات ميزانية بالإحساس', d: 'نقل الفلوس بين القنوات تخمين لما محدش يقدر يوريك الحساب.' },
      { t: 'تقارير بتاخد نص يوم', d: 'نسخ أرقام كل عميل في شرائح، وبعدين تشرح ليه مش زي المنصة.' },
    ],
    stepsTitle: 'بيشتغل إزاي',
    steps: [
      { t: 'اربط', d: 'سجّل دخول لكل منصة إعلانات بحسابها الرسمي. وفيه شرح جوه التطبيق لكل خطوة.' },
      { t: 'شوف', d: 'تقارير كل المنصات في داشبورد واحد لكل عميل، وفحص جودة البيانات الأول.' },
      { t: 'قرر', d: 'المحسّن بيحسب توزيع الميزانية بالكود. ومساعد ذكاء اصطناعي تتحكم فيه بيشرحه. وإنت اللي بتوافق.' },
    ],
    featuresTitle: 'هتاخد إيه',
    features: [
      { t: 'تقارير موحدة', d: 'Meta وGoogle وTikTok وSnapchat وX في داشبورد واحد. الإجماليات بتفضل لكل عملة ومش بتتحول من ورا ضهرك.' },
      { t: 'مساحة لكل عميل', d: 'مساحة منفصلة لكل عميل. بدّل العميل بضغطة وكل الصفحات تتبعه.' },
      { t: 'رابط تقرير للعميل', d: 'ابعت رابط تقرير للقراءة بس بهوية الوكالة. تلغيه في أي وقت. وتطبعه PDF.' },
      { t: 'محرك بحوث العمليات', d: 'توزيع الميزانية بيتحل بمحسّن مش بتخمين شات بوت. حساب عشري دقيق على الأرقام المسجلة.' },
      { t: 'دليل على كل رقم', d: 'الأرقام معلّمة ACTUAL أو EXPECTED أو SCENARIO مع مصدرها، فتقدر تدافع عنها قدام العميل.' },
      { t: 'بوابة جودة البيانات', d: 'البيانات الناقصة أو المتضاربة بتتعلّم وبتتوقف، ومش بتتملى أصفار.' },
      { t: 'صلاحيات الفريق', d: 'مالك ومدير ومحلل ومشاهد، ومالك الحساب محمي من الحذف.' },
      { t: 'موصّل Looker Studio', d: 'اسحب نفس الأرقام في التقارير اللي عملاءك متعودين عليها.' },
    ],
    trustTitle: 'متصمم عشان تثق فيه',
    trust: [
      'اقتراحات بس. AdPlatform عمره ما بيغير حملاتك ولا بيصرف فلوسك.',
      'البيانات الناقصة بتظهر "غير متاح" ومش صفر.',
      'مفتاح الذكاء الاصطناعي بتاعك إنت. هو بيشرح نتيجة المحسّن ومش بيألف أرقام.',
      'ربط حسابات الإعلانات بالتسجيل الرسمي لكل منصة، وتفصله في أي وقت.',
    ],
    forTitle: 'متعمل للوكالات',
    forText: 'لو بتدير إعلانات لأكتر من عميل على أكتر من منصة، AdPlatform بيشيل الإكسل اللي في النص: مكان واحد تشوف فيه النتايج وتشرحها وتقرر خطوة الميزانية الجاية.',
    finalTitle: 'شوفه على حساباتك إنت',
    finalSub: 'قولنا بتدير كام عميل وكام منصة وهنوريك الشغل خطوة بخطوة.',
    footer: 'AdPlatform. أرقام منقولة من المنصات، مش أرباح.',
    consentText: 'عايزين نعدّ الزيارات والضغطات وعمق التمرير في الصفحة دي عشان نحسّنها. ده بيخزّن رقم عشوائي في متصفحك. مش بنخزّن اسمك ولا إيميلك ولا عنوان IP في الإحصائيات دي. تقدر تسحب موافقتك في أي وقت.',
    privacyLink: 'الخصوصية وإعدادات التتبع',
    consentYes: 'موافق',
    consentNo: 'لا شكرًا',
  },
};
