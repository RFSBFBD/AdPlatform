/**
 * Arabic text for the API's stable error codes.
 *
 * The backend sends a machine code with every error and keeps its English message
 * as the fallback. The UI shows the Arabic text for a known code and only falls
 * back to the backend message when the code is new to this map.
 */
export const API_ERROR_AR: Record<string, string> = {
  ACCOUNT_ALREADY_CONNECTED: 'هذا الحساب متصل بالفعل.',
  ACCOUNT_METADATA_MISSING: 'بيانات الحساب من المزوّد ناقصة. أعد ربط الحساب.',
  ACCOUNT_NOT_FOUND: 'الحساب المطلوب غير موجود.',
  ACCOUNT_PENDING: 'الحساب لسه في انتظار الموافقة.',
  ACCOUNT_SUSPENDED: 'حساب الوكالة موقوف أو غير نشط. كلّم مالك الوكالة.',
  ACTION_NOT_ALLOWED: 'الإجراء ده غير مسموح في الحالة الحالية.',
  AI_BAD_REPLY: 'ردّ نموذج الذكاء الاصطناعي غير صالح. أعد المحاولة.',
  AI_BASE_URL_NOT_ALLOWED: 'عنوان الخدمة (Base URL) غير مسموح.',
  AI_CREDITS_EXHAUSTED: 'رصيد الذكاء الاصطناعي الشهري لخطتك انتهى، ويتجدد أول الشهر القادم.',
  AI_KEY_NOT_CONFIGURED: 'مفيش مفتاح API محفوظ للمزوّد ده. أضف المفتاح وجرّب تاني.',
  AI_NOT_CONFIGURED: 'الذكاء الاصطناعي لسه مش متظبط. أضف مزوّداً ومفتاحاً أولاً.',
  AI_PROVIDER_ERROR: 'المزوّد رجّع خطأ. جرّب تاني بعد شوية.',
  AI_TOO_MANY_ROUNDS: 'المحادثة وصلت الحد الأقصى من الخطوات. ابدأ بسؤال أقصر.',
  AI_UPSTREAM_REJECTED: 'المزوّد رفض الطلب. راجع المفتاح والإعدادات.',
  AI_UPSTREAM_UNREACHABLE: 'تعذّر الوصول لمزوّد الذكاء الاصطناعي. جرّب تاني.',
  BAD_REQUEST: 'الطلب غير صالح. راجع البيانات وجرّب تاني.',
  CLAIM_NOT_FOUND: 'طلب التجربة ده غير موجود.',
  CLIENT_NOT_FOUND: 'واحد من مساحات العملاء المختارة غير موجود.',
  CONFLICT: 'حصل تعارض مع حالة أحدث. أعد التحميل وجرّب تاني.',
  EMAIL_TAKEN: 'الإيميل ده عنده حساب بالفعل.',
  FORBIDDEN: 'مالكش صلاحية للإجراء ده.',
  GOOGLE_NOT_CONFIGURED: 'تسجيل الدخول بجوجل لسه مش متظبط.',
  INCOMPLETE_CONFIGURATION: 'الإعدادات ناقصة. كمّل البيانات المطلوبة.',
  INVALID_CREDENTIALS: 'الإيميل أو كلمة المرور غير صحيحة.',
  INVALID_EXCHANGE_CODE: 'رابط الدخول انتهت صلاحيته. جرّب تاني.',
  INVALID_OAUTH_STATE: 'جلسة الربط غير صالحة. ابدأ الربط من الأول.',
  INVALID_PHONE: 'أدخل رقم واتساب مع كود الدولة، مثال +201055370118.',
  INVITATION_INVALID: 'الدعوة دي مابقتش صالحة. اطلب دعوة جديدة من الوكالة.',
  METHOD_NOT_ALLOWED: 'الطلب ده غير مدعوم هنا.',
  MISSING_NAME: 'اكتب اسم الوكالة.',
  MISSING_PLAN: 'اختر خطة للاستمرار.',
  NOT_FOUND: 'العنصر المطلوب غير موجود.',
  NO_SUBSCRIPTION: 'الحساب ده مفيش عليه طلب خطة يتعدّل.',
  OAUTH_CALLBACK_FAILED: 'فشل رجوع الربط من المزوّد. جرّب تربط تاني.',
  OAUTH_REDIRECT_FAILED: 'تعذّر بدء الربط مع المزوّد. راجع إعداد تطبيق المنصة في الخطوة 1 (App ID وSecret) وبعدين جرّب تاني.',
  OWNER_ONLY: 'ده متاح لمالك الوكالة فقط.',
  OWNER_PROTECTED: 'حساب مالك الوكالة محمي ومينفعش يتغيّر.',
  PLAN_IN_USE: 'الخطة دي مستخدمة على حسابات، مينفعش تتشال.',
  PLAN_KEY_IN_USE: 'مفتاح الخطة ده مستخدم بالفعل.',
  PLAN_NOT_CHANGEABLE: 'الحساب ده عنده خطة نشطة بالفعل.',
  RATE_LIMIT_EXCEEDED: 'محاولات كتير في وقت قصير. استنى شوية وجرّب تاني.',
  REDIRECT_URI_NOT_ALLOWED: 'عنوان الرجوع (Redirect URI) غير مسموح.',
  REFRESH_COOLDOWN: 'التحديث بيحصل بسرعة. استنى شوية وجرّب تاني.',
  SERVER_ERROR: 'حصل خطأ غير متوقع عندنا. جرّب تاني بعد شوية.',
  SERVICE_UNAVAILABLE: 'الخدمة مش متاحة دلوقتي. جرّب تاني بعد شوية.',
  SESSION_EXPIRED: 'الجلسة انتهت. سجّل الدخول تاني.',
  SNAPSHOT_CHANGED: 'اللقطة اتغيّرت من آخر قراءة. أعد التحميل.',
  STATUS_UNAVAILABLE: 'الحالة مش متاحة دلوقتي. جرّب تاني.',
  SUBSCRIPTION_EXPIRED: 'الاشتراك انتهى. جدّده للاستمرار.',
  SUBSCRIPTION_INACTIVE: 'الاشتراك غير نشط.',
  TRACKING_DISABLED: 'التتبّع متوقف للحساب ده.',
  TRIAL_EXPIRED: 'فترة التجربة انتهت.',
  UNAUTHENTICATED: 'لازم تسجّل الدخول الأول.',
  UNAUTHORIZED: 'لازم تسجّل الدخول الأول.',
  UNSUPPORTED_PROVIDER: 'المزوّد ده غير مدعوم.',
  VALIDATION_FAILED: 'راجع البيانات المدخلة وجرّب تاني.',
};

/** Arabic text for a code, or undefined when the code is not in the map yet. */
export function apiErrorAr(code: string | null | undefined): string | undefined {
  return code ? API_ERROR_AR[code] : undefined;
}
