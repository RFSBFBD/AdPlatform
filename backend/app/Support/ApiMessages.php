<?php

namespace App\Support;

/** Arabic versions of user-visible API messages. English stays the default; Arabic is chosen by the Accept-Language header. */
class ApiMessages
{
    public static function translate(string $text): string
    {
        $t = trim($text);
        $exact = self::exact();
        if (isset($exact[$t])) {
            return $exact[$t];
        }
        foreach (self::patterns() as $re => $out) {
            if (preg_match($re, $t, $m)) {
                $r = $out;
                foreach ($m as $i => $v) {
                    if ($i > 0) {
                        $r = str_replace('{'.$i.'}', $v, $r);
                    }
                }

                return $r;
            }
        }

        return $text;
    }

    /** Walk a decoded JSON payload and translate every message-like string. */
    public static function walk(mixed $data, ?string $key = null): mixed
    {
        if (is_array($data)) {
            foreach ($data as $k => $v) {
                $data[$k] = self::walk($v, is_string($k) ? $k : $key);
            }

            return $data;
        }
        if (is_string($data) && in_array($key, ['message', 'reason', 'note', 'detail', 'hint', 'error_message', 'limits'], true)) {
            return self::translate($data);
        }

        return $data;
    }

    private static function patterns(): array
    {
        return [
            '/^Too many login attempts\. Please try again in (\d+) seconds\.$/' => 'محاولات دخول كثيرة. حاول مرة أخرى بعد {1} ثانية.',
            '/^User role updated to (.+)\.$/' => 'تم تحديث دور المستخدم إلى {1}.',
            '/^AI configuration for (.+) removed successfully\.$/' => 'تم حذف إعداد الذكاء الاصطناعي لـ {1}.',
            '/^AI configuration for (.+) updated successfully\.$/' => 'تم تحديث إعداد الذكاء الاصطناعي لـ {1}.',
            '/^Configuration for (.+) is incomplete\. App ID and Secret are required\.$/' => 'إعداد {1} غير مكتمل. معرّف التطبيق والسر مطلوبان.',
            '/^Configuration for (.+) updated successfully\.$/' => 'تم تحديث إعداد {1}.',
            '/^Connection to (.+) verified successfully\.$/' => 'تم التحقق من الاتصال بـ {1} بنجاح.',
            '/^Could not reach the (.+) API\. Check the endpoint URL and try again\.$/' => 'تعذّر الوصول إلى واجهة {1}. راجع رابط الخدمة وحاول مرة أخرى.',
            "/^Disconnected account '(.+)'\.$/" => "تم فصل الحساب '{1}'.",
            '/^No API key is saved for (.+)\. Add the key, then test again\.$/' => 'لا يوجد مفتاح محفوظ لـ {1}. أضف المفتاح ثم أعد الاختبار.',
            '/^Password reset requested for an account with status: (.+)\.$/' => 'طُلبت إعادة تعيين كلمة السر لحساب حالته: {1}.',
            "/^Provider '(.+)' is not supported\.$/" => "المنصة '{1}' غير مدعومة.",
            '/^Synchronization queued for (.+) \((.+)\)\.$/' => 'تمت جدولة المزامنة لحساب {1} ({2}).',
            "/^The account '(.+)' \((.+)\) is already connected to another user\.$/" => "الحساب '{1}' ({2}) مرتبط بالفعل بمستخدم آخر.",
            "/^The provider did not return a currency or timezone for '(.+)' \((.+)\), so it was not connected\. Nothing was assumed\.$/" => "لم تُرجع المنصة عملة أو منطقة زمنية للحساب '{1}' ({2}) فلم يتم ربطه. لم نفترض أي شيء.",
            '/^Your plan includes (\d+) team seats and (\d+) are used \(members and pending invitations\)\. Upgrade to add more\.$/' => 'باقتك تشمل {1} مقاعد فريق و{2} مستخدمة (أعضاء ودعوات معلّقة). رقّ الباقة لإضافة المزيد.',
            '/^Your plan includes (\d+) client workspaces and you have (\d+)\. Upgrade or add an extra workspace \((.+) EGP per month\)\.$/' => 'باقتك تشمل {1} مساحات عمل للعملاء ولديك {2}. رقّ الباقة أو أضف مساحة إضافية ({3} جنيه شهريًا).',
            '/^Your plan includes (\d+) ad platforms and (\d+) are already connected\. Upgrade to connect another\.$/' => 'باقتك تشمل {1} منصات إعلانية و{2} مرتبطة بالفعل. رقّ الباقة لربط منصة أخرى.',
            '/^Forecasting needs at least (\d+) complete days; got (\d+)\. No number was produced\.$/' => 'التنبؤ يحتاج {1} يومًا كاملًا على الأقل، المتاح {2}. لم يتم إنتاج أي رقم.',
            '/^Diagnostics need at least (\d+) complete days in each window \(current (\d+), baseline (\d+)\)\. No pattern was classified\.$/' => 'التشخيص يحتاج {1} يومًا كاملًا على الأقل في كل نافذة (الحالية {2}، المرجعية {3}). لم يتم تصنيف أي نمط.',
        ];
    }

    private static function exact(): array
    {
        return [
            'Account created. You can sign in now.' => 'تم إنشاء الحساب. تقدر تسجّل الدخول الآن.',
            'Authorization session has expired. Please re-authenticate.' => 'انتهت جلسة التفويض. أعد المصادقة من فضلك.',
            'Google sign-in is not set up yet.' => 'تسجيل الدخول بجوجل غير مفعّل بعد.',
            'If that email is registered, a reset link is on its way.' => 'لو كان البريد مسجّلًا، فرابط إعادة التعيين في الطريق إليه.',
            'Enter the WhatsApp number with its country code, for example +201055370118.' => 'اكتب رقم الواتساب مع كود الدولة، مثال +201055370118.',
            'Verify the WhatsApp number with the code we sent before creating the account.' => 'أكد رقم الواتساب بالكود اللي بعتناه قبل إنشاء الحساب.',
            'Verify the WhatsApp number with the code we sent before saving the details.' => 'أكد رقم الواتساب بالكود اللي بعتناه قبل حفظ البيانات.',
            'That code has expired. Ask for a new one.' => 'انتهت صلاحية الكود. اطلب كود جديد.',
            'That code is not correct.' => 'الكود غير صحيح.',
            'Too many wrong attempts. Ask for a new code.' => 'محاولات خاطئة كثيرة. اطلب كود جديد.',
            'That code can no longer be used. Ask for a new one.' => 'الكود لم يعد صالحًا. اطلب كود جديد.',
            'Email verified.' => 'تم تأكيد البريد الإلكتروني.',
            'Registration received. The account stays pending until the owner activates it after payment on WhatsApp.' => 'تم استلام طلبك. الحساب يبقى قيد الانتظار لحد ما يتم تفعيله بعد الاشتراك على واتساب.',
            'Profile saved. Confirm the code we sent to your email, and the account stays pending until the owner activates it after payment on WhatsApp.' => 'تم حفظ بياناتك. أكد الكود اللي بعتناه على بريدك، والحساب يبقى قيد الانتظار لحد التفعيل بعد الاشتراك على واتساب.',
            'Verification sender settings saved.' => 'تم حفظ إعدادات إرسال كود التحقق.',
            'The verification email could not be sent.' => 'تعذّر إرسال إيميل التحقق.',
            'The code could not be sent.' => 'تعذّر إرسال الكود.',
            'No AI key is set for your account yet. Add one with the API key button.' => 'لا يوجد مفتاح ذكاء اصطناعي لحسابك بعد. أضف واحدًا من زر مفتاح API.',
            'No owned accounts for the selected reporting scope.' => 'لا توجد حسابات مملوكة لنطاق التقرير المحدد.',
            'One of the selected client workspaces does not exist.' => 'إحدى مساحات العملاء المختارة غير موجودة.',
            'Only the agency owner can create or delete client workspaces.' => 'مالك الوكالة فقط يقدر ينشئ أو يحذف مساحات العملاء.',
            'Only the agency owner can manage the team.' => 'مالك الوكالة فقط يقدر يدير الفريق.',
            'Password updated. You can sign in with the new password.' => 'تم تحديث كلمة السر. تقدر تسجّل الدخول بها الآن.',
            'Platform owner access only.' => 'متاح لمالك المنصة فقط.',
            'Profile saved. The account stays pending until the owner activates it after payment on WhatsApp.' => 'تم حفظ الملف. يظل الحساب معلّقًا حتى يفعّله المالك بعد الدفع عبر واتساب.',
            'Registration received. The account stays pending until the owner activates it after payment on WhatsApp.' => 'تم استلام التسجيل. يظل الحساب معلّقًا حتى يفعّله المالك بعد الدفع عبر واتساب.',
            'Successfully logged out.' => 'تم تسجيل الخروج.',
            'Thanks, your suggestion reached us.' => 'شكرًا، وصلنا اقتراحك.',
            'The OAuth state parameter is invalid or has expired.' => 'معامل الحالة في الربط غير صالح أو انتهت صلاحيته.',
            'The data or the result changed since the one on screen (for example a sync arrived). Nothing was sent to AI. Solve again to get a fresh result.' => 'تغيّرت البيانات أو النتيجة عمّا هو معروض (مثلًا وصلت مزامنة). لم يُرسل شيء للذكاء الاصطناعي. أعد الحل للحصول على نتيجة محدّثة.',
            'The model answered in an unexpected format. Try again.' => 'رد النموذج بصيغة غير متوقعة. حاول مرة أخرى.',
            'The monthly AI credits for your plan are used up. They reset at the start of next month.' => 'استُهلكت رصيد الذكاء الاصطناعي الشهري لباقتك. يتجدد مطلع الشهر القادم.',
            'The monthly AI credits for your plan are used up. They reset at the start of next month, or ask the platform owner for more.' => 'استُهلك رصيد الذكاء الاصطناعي الشهري لباقتك. يتجدد مطلع الشهر القادم، أو اطلب المزيد من مالك المنصة.',
            'The platform owner account cannot be suspended.' => 'لا يمكن إيقاف حساب مالك المنصة.',
            'The provided credentials do not match our records.' => 'بيانات الدخول غير مطابقة لسجلاتنا.',
            'The provider connection failed. Check the provider settings and try again.' => 'فشل الاتصال بالمنصة. راجع إعدادات المنصة وحاول مرة أخرى.',
            'The question needed too many lookups. Ask something narrower.' => 'السؤال احتاج عمليات بحث كثيرة. اسأل سؤالًا أضيق.',
            'The sign-in link expired. Please try again.' => 'انتهت صلاحية رابط الدخول. حاول مرة أخرى.',
            'This agency account is not active.' => 'حساب الوكالة هذا غير نشط.',
            'This email already has an account.' => 'هذا البريد لديه حساب بالفعل.',
            'This invitation is not valid any more. Ask the agency for a new one.' => 'هذه الدعوة لم تعد صالحة. اطلب من الوكالة دعوة جديدة.',
            'This redirect URI is not on the server allowlist (OAUTH_ALLOWED_REDIRECT_URIS). It must match what is registered with the provider.' => 'رابط إعادة التوجيه هذا غير مدرج في قائمة السماح بالخادم (OAUTH_ALLOWED_REDIRECT_URIS). يجب أن يطابق المسجّل لدى المنصة.',
            'User account removed.' => 'تم حذف حساب المستخدم.',
            'User created successfully.' => 'تم إنشاء المستخدم.',
            'You cannot delete your own account.' => 'لا يمكنك حذف حسابك أنت.',
            'You cannot modify your own role.' => 'لا يمكنك تعديل دورك أنت.',
            'You do not have access to this ad account.' => 'ليس لديك صلاحية الوصول إلى هذا الحساب الإعلاني.',
            'You do not have permission to disconnect advertising accounts.' => 'ليس لديك صلاحية فصل الحسابات الإعلانية.',
            'You do not have permission to manage this ad account.' => 'ليس لديك صلاحية إدارة هذا الحساب الإعلاني.',
            'You do not have permission to sync this ad account.' => 'ليس لديك صلاحية مزامنة هذا الحساب الإعلاني.',
            'You do not have permission to view this campaign.' => 'ليس لديك صلاحية عرض هذه الحملة.',
            'Your account is pending activation. The platform owner will contact you on WhatsApp.' => 'حسابك في انتظار التفعيل. سيتواصل معك مالك المنصة على واتساب.',
            'Your account is suspended or inactive. Contact the platform owner on WhatsApp for details.' => 'حسابك موقوف أو غير نشط. تواصل مع مالك المنصة على واتساب لمعرفة التفاصيل.',
            'Your account is suspended or inactive.' => 'حسابك موقوف أو غير نشط.',
            'Your agency account is suspended or inactive. Contact your agency owner.' => 'حساب وكالتك موقوف أو غير نشط. تواصل مع مالك الوكالة.',
            'Your subscription period has ended. Contact the platform owner on WhatsApp to renew.' => 'انتهت فترة اشتراكك. تواصل مع مالك المنصة على واتساب للتجديد.',
            'Account not found.' => 'الحساب غير موجود.',
            'Unauthenticated.' => 'يجب تسجيل الدخول.',
            'This action is unauthorized.' => 'هذا الإجراء غير مصرّح به.',
            'Server Error' => 'خطأ في الخادم.',
            'Not Found' => 'غير موجود.',
            'Too Many Attempts.' => 'محاولات كثيرة. حاول لاحقًا.',
            'The given data was invalid.' => 'البيانات المُدخلة غير صالحة.',
            'Asynchronous reports require a durable queue worker, not the synchronous driver.' => 'التقارير غير المتزامنة تحتاج عامل طابور دائم، وليس المشغّل المتزامن.',
            'No stored rows in selected window. Missing is not zero.' => 'لا توجد صفوف محفوظة في الفترة المحددة. المفقود ليس صفرًا.',
            'More than 5000 campaign/day rows; no partial totals shown.' => 'أكثر من 5000 صف حملة/يوم. لا تُعرض إجماليات جزئية.',
            'Campaign/day row limit exceeded.' => 'تم تجاوز حد صفوف الحملة/اليوم.',
            'Snapshot checksum mismatch.' => 'عدم تطابق بصمة اللقطة.',
            'No scenario was produced.' => 'لم يتم إنتاج أي سيناريو.',
            'No scenario produced; nothing to certify.' => 'لم يتم إنتاج سيناريو، لا يوجد ما يُعتمد.',
            'Custom allocation exceeds the stated period budget.' => 'التوزيع المخصص يتجاوز ميزانية الفترة المحددة.',
            'Minimum allocations exceed the cap.' => 'الحدود الدنيا للتوزيع تتجاوز السقف.',
            'Entity limits conflict.' => 'حدود الكيانات متعارضة.',
            'Exact native operands only. Legacy source precision may already be lost. Original snapshots describe returned rows, not complete inventory or final billing. No unique outcomes or source truth is established.' => 'معاملات أصلية فقط. قد تكون دقة المصدر القديم فُقدت بالفعل. اللقطات الأصلية تصف الصفوف المُعادة، وليست الجرد الكامل ولا الفاتورة النهائية. ولا تُثبت نتائج فريدة ولا حقيقة المصدر.',
            'The unperturbed optimization has no feasible solution.' => 'التحسين الأصلي بلا حل ممكن.',
            'Finite positive chart range required.' => 'مطلوب نطاق رسم موجب ومحدود.',
            'Zero variance; EWMA not applicable.' => 'التباين صفر، لا ينطبق EWMA.',
            'Zero pooled variance.' => 'التباين المجمّع صفر.',
            'Missing, nonfinite or negative source values.' => 'قيم مصدر مفقودة أو غير محدودة أو سالبة.',
            'History does not match the last21 completed account-local days.' => 'السجل لا يطابق آخر 21 يومًا مكتملًا بتوقيت الحساب.',
            'A verified IANA reporting timezone is required.' => 'مطلوب توقيت تقارير IANA موثّق.',
            'Known currency and verified IANA timezone required.' => 'مطلوب عملة معروفة وتوقيت IANA موثّق.',
            'One known reporting timezone and currency required.' => 'مطلوب توقيت تقارير وعملة معروفان.',
            'Known consistent currency, provider and IANA timezone required.' => 'مطلوب عملة ومنصة وتوقيت IANA معروفة ومتسقة.',
            'Currency, provider or missing metric inconsistency. No total shown.' => 'تعارض في العملة أو المنصة أو مقياس مفقود. لا يُعرض إجمالي.',
            'Metric currency/provider disagrees with its connected account.' => 'عملة/منصة المقياس لا تطابق حسابه المرتبط.',
            'Diagnostics require complete comparable windows in a single shared currency.' => 'التشخيص يتطلب نوافذ كاملة قابلة للمقارنة بعملة مشتركة واحدة.',
            'Archived run abstained. No curves are replayed and no objective is substituted.' => 'التشغيل المؤرشف امتنع عن النتيجة. لا تُعاد المنحنيات ولا يُستبدل هدف.',
            'This run has no archived snapshot. Older runs cannot be reconstructed from a hash.' => 'هذا التشغيل بلا لقطة مؤرشفة. التشغيلات الأقدم لا يمكن إعادة بنائها من البصمة.',
            'Stored inputs or result differ from their creation checksum.' => 'المدخلات أو النتيجة المحفوظة تختلف عن بصمة إنشائها.',
            'Entity replay requires matching engine version.' => 'إعادة تشغيل الكيان تتطلب نفس إصدار المحرك.',
            'Successful archived entity result required.' => 'مطلوب نتيجة كيان مؤرشفة ناجحة.',
            'Only listed evidence intents are supported; no free-form numeric answer is generated.' => 'الأسئلة المدعومة هي المدرجة فقط. لا تُولَّد إجابة رقمية حرة.',
            'No calibrated confidence probability for allocation shifts. Stability and stress ranges are not confidence intervals.' => 'لا يوجد احتمال ثقة معايَر لتحولات التوزيع. نطاقات الثبات والضغط ليست فترات ثقة.',
            'Independent forecast results were not computed for this optimization snapshot. Scenario values are not forecasts.' => 'لم تُحسب نتائج تنبؤ مستقلة لهذه اللقطة. قيم السيناريو ليست تنبؤات.',
            'The target exceeds the modeled maximum within the stated cap and channel bounds.' => 'الهدف يتجاوز الحد الأقصى المنمذج ضمن السقف وحدود القنوات.',
            'The stated target ratio exceeds the numerical maximum within the bounds. No allocation.' => 'نسبة الهدف تتجاوز الحد الأقصى العددي ضمن الحدود. لا يوجد توزيع.',
            'Definition already exists. Definitions are immutable once declared; use a new external key for changed semantics.' => 'التعريف موجود بالفعل. التعريفات لا تتغير بعد إعلانها، استخدم مفتاحًا خارجيًا جديدًا لمعنى مختلف.',
            'Snapchat is not included in All Channels totals: the implemented source supports spend only and is unverified. Select Snapchat to view its stored spend separately.' => 'سناب شات غير مضمّن في إجماليات كل القنوات: المصدر المنفّذ يدعم الإنفاق فقط وغير موثّق. اختر سناب شات لعرض إنفاقه المحفوظ منفصلًا.',
        ];
    }
}
