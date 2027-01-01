# Sdad — نظام إدارة المكاتب

نظام عربي RTL لإدارة أعمال مكاتب حلول السداد، مع الحفاظ على تجربة الاستخدام الحالية وإتاحة تشغيل الخدمة لأكثر من مكتب على نفس التطبيق.

## البنية

- الواجهة الحالية: HTML / CSS / JavaScript في جذر المشروع.
- API: Cloudflare Pages Functions داخل `functions/api`.
- قاعدة البيانات: PostgreSQL على Neon.
- تعدد المكاتب: `tenant_id` + عضويات وصلاحيات لكل مكتب.
- المصادقة: جلسة موقعة في Cookie من نوع HttpOnly وSameSite=Lax.
- عزل البيانات: PostgreSQL Row Level Security، مع تعيين سياق المستخدم والمكتب داخل كل معاملة من الخادم.
- لا توجد أي مفاتيح أو بيانات اتصال بقاعدة البيانات داخل ملفات المتصفح.

## وظائف API

- `POST /api/auth/register` — إنشاء حساب مالك ومكتب مستقل.
- `POST /api/auth/login` و`POST /api/auth/logout`.
- `GET /api/me` — المستخدم والمكتب الحالي.
- `GET/POST /api/offices` و`POST /api/auth/switch-office` — عرض المكاتب وإنشاء مكتب إضافي والتبديل بينها.
- `GET /api/office/snapshot` — بيانات المكتب.
- `POST /api/office/resources` — إنشاء عميل أو حساب بنكي أو سجل سيارة.
- `POST /api/office/transactions` — إضافة سداد أو مصروف أو تغطية.
- `POST /api/office/settings` — تحديث هوية المكتب.
- `GET/POST /api/office/members` — عرض أعضاء المكتب وإضافة مستخدم مسجل بصلاحية محددة.

## جداول قاعدة البيانات

`app_users`, `tenants`, `tenant_members`, `subscription_plans`, `tenant_subscriptions`, `clients`, `client_payments`, `expenses`, `banks`, `cars`, `coverages`, `audit_logs`, `schema_migrations`.

كل بيانات العمل مرتبطة بمكتب. لا يتم إنشاء بيانات مكتب وهمية عند تهيئة قاعدة البيانات. بيانات `seed.js` القديمة مخصصة للعرض المحلي فقط ولا تُرفع إلى Neon.

## إعداد Cloudflare Pages

المشروع متصل بمستودع GitHub `comamedo124-png/Sdad` والفرع `main`.

أضف المتغير السري التالي في Cloudflare Pages > Settings > Variables and Secrets > Production:

1. `DATABASE_URL`: رابط الاتصال الخاص بقاعدة Neon `sdad`، باستخدام دور التشغيل محدود الصلاحيات `sdad_app`، وليس مالك القاعدة.

تم توليد `SESSION_SECRET` عشوائيًا وضبطه بالفعل كسر في إعدادات Production. إذا أنشأت بيئة جديدة، أضف لها سرًا مستقلًا لا يقل عن 32 حرفًا.

لا تضف القيم في GitHub أو في ملفات الواجهة. بعد حفظ المتغيرات، أعد نشر آخر deployment.

## التطوير المحلي

1. `npm install`
2. أنشئ ملف `.dev.vars` محليًا اعتمادًا على `.dev.vars.example`.
3. شغّل Pages محليًا عبر Wrangler: `npx wrangler pages dev .`.

لا ترفع `.dev.vars` أو أي ملف يحوي أسرارًا.

## الأمان والتشغيل

- لا تفتح اتصال Neon للمتصفح.
- لا تشارك DATABASE_URL أو SESSION_SECRET.
- دور قاعدة البيانات المستخدم من Pages يجب أن يكون خاصًا بالخادم.
- يتم التحقق من عضوية المستخدم وصلاحيته الحالية عند كل طلب API.
- دور التشغيل `sdad_app` لا يملك `BYPASSRLS`، وتم اختبار منع قراءة سجل من مكتب آخر.
- سياسات RLS مطبقة على جداول المكتب والعمليات والاشتراكات وسجل التدقيق.
- الباقات أُنشئت بأسعار صفرية قابلة للضبط؛ لم يتم اعتماد أسعار تجارية نهائية.
- تسجيل الحسابات متاح حاليًا مع حد لمحاولات الدخول؛ لم يتم إعداد التحقق من البريد أو بوابة دفع.
- ترحيل Supabase القديم داخل `supabase/migrations` محفوظ كمرجع تاريخي فقط، ولا يُطبق على Neon.

## ملفات التشغيل الأساسية

- `index.html`, `app.css`, `seed.js`, `store.js`, `accounting.js`, `ui.js`, `app.js`.
- `api.js` — عميل API للمتصفح.
- `functions/api` — مصادقة وخدمات الخادم.
- `db/migrations` — مخططات Neon المتتابعة.
