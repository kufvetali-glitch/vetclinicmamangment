# بناء تطبيق أندرويد (APK / AAB) — إدارة العيادة البيطرية الذكي

مشروع أندرويد جاهز في `frontend/android` (Capacitor 7، المعرّف `iq.vetpro.clinic`، أيقونة التطبيق مضافة).
التطبيق يفتح موقع النظام نفسه داخل غلاف أندرويد (`server.url` في `frontend/capacitor.config.json`)، لذلك:
تسجيل الدخول، العمل دون اتصال (IndexedDB + Service Worker) والمزامنة تعمل كما في المتصفح، وأي تحديث تنشره يصل للتطبيق فوراً دون إعادة بناء.

## قبل البناء (مرة واحدة)
1. انشر التطبيق (Deploy) ثم ضع الرابط المنشور بدل رابط المعاينة في `frontend/capacitor.config.json` → `server.url`.
2. نزّل الكود (Download / GitHub) وثبّت: Node 20+، Android Studio (يتضمن JDK 21 و Android SDK 35).

## البناء من GitHub (الأسهل)
يبني سير العمل `Android app` ملف APK من تبويب Actions، أو عند رفع وسم مثل `v1.3.0`.
إذا كان مفتاح التوقيع في أسرار المستودع (`ANDROID_KEYSTORE_BASE64` و `ANDROID_KEYSTORE_PASSWORD`) نُشر الملف موقّعاً في صفحة الإصدارات،
وإلا بقي بلا توقيع في إصدار مسودة ويحتاج توقيعاً قبل التثبيت. لا تضع المفتاح في الكود.
ارفع `versionCode` في `frontend/android/app/build.gradle` قبل كل إصدار، واستخدم المفتاح نفسه دائماً وإلا رفض الهاتف التحديث.

## البناء على جهازك
```bash
cd frontend
yarn install
yarn build
npx cap sync android
npx cap open android      # يفتح المشروع في Android Studio
```
- APK للتجربة: في Android Studio → Build → Build App Bundle(s) / APK(s) → Build APK(s).
  أو من الطرفية: `cd android && ./gradlew assembleDebug` → `android/app/build/outputs/apk/debug/app-debug.apk`
- AAB لمتجر Google Play: Build → Generate Signed App Bundle → أنشئ مفتاح توقيع (keystore) واحفظه بأمان.

## ملاحظات
- لتغيير الاسم أو المعرّف: `appName` / `appId` في `capacitor.config.json` ثم `npx cap sync android`.
- لم يُبنَ APK على خادم التطوير لأن معالجه ARM (aarch64) وأدوات أندرويد الرسمية (aapt2) تعمل على x86_64 فقط.
