<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><title>كود التحقق</title></head>
<body style="font-family: Arial, Tahoma, sans-serif; background:#f6e9dc; padding:24px; color:#2a0817;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px;">
    <h1 style="font-size:20px;margin:0 0 12px;">كود التحقق في قرارات</h1>
    <p style="margin:0 0 16px;line-height:1.7;">استخدم الكود التالي لإكمال إنشاء حسابك. الكود صالح {{ $ttlMinutes }} دقائق ولمرة واحدة.</p>
    <p style="font-size:30px;font-weight:bold;letter-spacing:6px;margin:0 0 20px;color:#4a0e27;">{{ $code }}</p>
    <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
    <p style="direction:ltr;text-align:left;margin:0 0 8px;line-height:1.6;">Your Qarrarat verification code is <b>{{ $code }}</b>. It expires in {{ $ttlMinutes }} minutes and works once.</p>
    <p style="font-size:12px;color:#888;margin:0;">لو لم تطلب هذا الكود، تجاهل الرسالة. / If you did not ask for this code, ignore this email.</p>
  </div>
</body>
</html>
