# دليل تشغيل نظام سمو

الوقت المتوقع: 20 إلى 30 دقيقة، مرة واحدة فقط.

## 1. قاعدة البيانات (Supabase)

1. افتح [supabase.com](https://supabase.com) وأنشئ مشروعاً جديداً باسم `sumou` (المنطقة الأقرب: Frankfurt أو Mumbai).
2. من القائمة الجانبية افتح **SQL Editor**، والصق محتوى الملف `supabase/migrations/0001_foundation.sql` كاملاً، ثم اضغط **Run**.
   بعدها افتح استعلاماً جديداً والصق الملف `supabase/migrations/0002_general_ledger.sql` (النظام المالي والمحاسبي ودليل الحسابات) ثم **Run**.
   ثم استعلاماً ثالثاً والصق الملف `supabase/migrations/0003_spend_cycle.sql` (طلبات الصرف، السندات، كشوف حساب السائقين والموظفين، الصلاحيات المالية، الإشعارات، التدفقات النقدية) ثم **Run**. ثم الملف `supabase/migrations/0004_branding.sql` (الشعارات وهوية الشركات والشركاء). ثم `supabase/migrations/0005_branding_tighten.sql`. ثم `supabase/migrations/0006_driver_daily.sql` (السجل اليومي للسائقين وأسعار المنصات). ثم `supabase/migrations/0007_cash_handovers.sql` (تسليم الكاش مع صورة المستند). ثم `supabase/migrations/0008_payroll_leave_alerts.sql` (الرواتب الشهرية والإجازات وتنبيهات الإيميل). الترتيب مهم: من 0001 إلى 0008.
   إن كان النظام يعمل عندك من قبل، شغّل فقط الملفات الجديدة التي لم تشغّلها بعد (كل ملف يمكن تشغيله أكثر من مرة دون ضرر في 0004).
3. من **Authentication → Sign In / Providers**: أوقف خيار **Allow new users to sign up** (الدخول بالدعوة فقط).
4. من **Authentication → URL Configuration**: ضع في **Site URL** رابط النظام (مثلاً `https://sumou.vercel.app`).
5. من **Authentication → Emails → Templates**:
   - قالب **Invite user**: غيّر الرابط إلى
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/set-password`
   - قالب **Reset Password**: غيّر الرابط إلى
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/set-password`
6. من **Project Settings → API** انسخ: `Project URL` و`anon public key` و`service_role key` (هذا المفتاح سري، لا ترسله لأحد).

7. انشر الدالة `supabase/functions/create-user` باسم `create-user` مع إبقاء **Verify JWT** مفعّلاً. هي التي تضيف المستخدمين من صفحة المستخدمين، ولا تحتاج أي مفتاح.

## 2. أول مستخدم (المدير العام)

من **Authentication → Users → Add user → Create new user** أدخل بريدك وكلمة مرور، وفعّل **Auto Confirm User**.
أول مستخدم يُنشأ في النظام يصبح تلقائياً **المدير العام** بكل الصلاحيات. بعد ذلك تُضاف بقية الحسابات من داخل النظام (صفحة المستخدمين).

## 3. النشر (Vercel)

1. افتح [vercel.com](https://vercel.com) وسجّل الدخول بحساب GitHub.
2. **Add New → Project** واختر المستودع `sumou-system`.
3. في **Environment Variables** أضف:

| الاسم | القيمة |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_...`) |
| `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_...`، سري) |
| `NEXT_PUBLIC_SITE_URL` | رابط النظام بعد النشر، مثل `https://sumou.vercel.app` |

4. اضغط **Deploy**. بعد النشر ادخل بالبريد وكلمة المرور من الخطوة 2.

## 4. البريد الإلكتروني

Supabase يرسل رسائل الدعوة واستعادة كلمة المرور ببريده المجاني (عدد محدود من الرسائل في الساعة).
لاحقاً نربط بريد الشركة عبر **Project Settings → Authentication → SMTP** ليصل البريد باسم الشركة.

## 5. أول استخدام مقترح

1. **الشركات**: أضف الشركات التابعة.
2. **الموظفون**: أضف المشرفين أولاً (نوع الوظيفة: مشرف)، ثم السائقين.
3. **المجموعات**: أنشئ المجموعات واختر لكل مجموعة مشرفها، ثم أضف السائقين إليها.
4. **الأسطول**: أضف السيارات، ثم سلّم كل سيارة لسائقها مع الصور وقراءة العداد.
5. **المستخدمون**: أضف المشرفين والموظفين (اسم وبريد وكلمة مرور، ويدخلون فوراً)، واربط حساب كل مشرف بملفه الوظيفي ليرى سائقيه فقط.
6. **الصلاحيات**: عدّل ما يراه كل دور إن احتجت.

## تنبيهات الانتهاء بالإيميل (اختياري)

1. أنشئ حساباً مجانياً في https://resend.com ثم API Keys ثم Create API Key، وانسخ المفتاح.
2. في Vercel: Settings ثم Environment Variables، أضف:
   - `RESEND_API_KEY` = المفتاح من Resend
   - `CRON_SECRET` = أي كلمة طويلة عشوائية (يستخدمها Vercel لتشغيل التنبيه اليومي)
   - (اختياري) `ALERT_FROM` = عنوان المرسل بعد توثيق نطاقك في Resend، مثل `Sumou ERP <alerts@yourdomain.com>`
3. Deployments ثم Redeploy.
4. في النظام: الإدارة والإعدادات ثم «تنبيهات الانتهاء بالإيميل» ثم «أرسل رسالة تجربة إلى بريدي الآن».

بدون توثيق نطاق في Resend، يصل الإيميل فقط إلى البريد الذي سجّلت به في Resend.
