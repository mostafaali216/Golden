# تطبيقا Golden (أندرويد + ويندوز) — مربوطان بنفس الموقع

الموقع والتطبيقان يتكلمون مع **نفس الخادم ونفس قاعدة البيانات** (نفس الـ API)، فأي حاجة تحصل في واحد تظهر في الباقي
(المحادثات لحظيًا عبر SSE، والزيارات والمخزن والحسابات من نفس الجداول). كل مستخدم له نفس صلاحياته (تأتي من الخادم في `user.perms`).

## كيف يعمل الربط
- التطبيق يضم الواجهة داخله (ليس WebView لرابط) ويتصل بالخادم عبر `Authorization: Bearer <token>`؛ تسجيل الدخول بـ `client:"app"` يُرجع التوكن.
- عنوان الخادم: يُكتب وقت البناء (`GOLDEN_SERVER`) أو يدخله المستخدم أول مرة في شاشة الدخول.
- على الخادم يُسمح للتطبيقات تلقائيًا (capacitor/https://localhost, app://golden). لأي أصل إضافي: متغير البيئة `CORS_ORIGINS`.
- لازم الخادم يعمل على **HTTPS** حتى يعمل الميكروفون/الكاميرا وتسجيل الصوت.

## بناء APK
أسهل طريق: ارفع المشروع على GitHub ← تبويب Actions ← **Build Golden apps** ← Run workflow وأدخل رابط الخادم ← حمّل `Golden-apk`.
أو محليًا (يتطلب Node 22 + JDK 17 + Android SDK):
```
cd apps/android && npm install
GOLDEN_SERVER=https://your-site.com npm run build:apk
```
الناتج: `apps/android/android/app/build/outputs/apk/debug/app-debug.apk` (للنشر على المتجر وقّعه بمفتاحك: `./gradlew assembleRelease`).

## بناء EXE (ويندوز)
نفس الـ workflow (job `exe`) أو على ويندوز:
```
cd apps/desktop && npm install
set GOLDEN_SERVER=https://your-site.com && npm run build:exe
```
الناتج في `apps/desktop/dist` (مثبّت NSIS + نسخة Portable). للتجربة بدون بناء: `npm start`.

## ملاحظات
- التطبيقات تعرض الواجهة المضمنة محليًا (تفتح أسرع). تحديث الواجهة يتطلب إعادة بناء التطبيق، أما تحديثات الخادم فتصل فورًا.
- إشعارات الخلفية والتطبيق مغلق على أندرويد تحتاج Firebase (FCM)؛ الحالي إشعارات أثناء فتح التطبيق.
