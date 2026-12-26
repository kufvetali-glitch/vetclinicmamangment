<div dir="rtl">

# نظام إدارة العيادة البيطرية (Veterinary Clinic Management System)

🌐 **الموقع:** https://vetcare-pro-npvk.onrender.com

نظام عربي متكامل لإدارة العيادات البيطرية: الحيوانات، المربّون، الزيارات، اللقاحات، الوصفات، الفواتير، المخزون، المالية والتقارير — **تطبيق ويب تقدّمي (PWA)** يعمل دون إنترنت مع مزامنة تلقائية.

## يعمل على جميع الأنظمة
| النظام | طريقة الاستخدام |
|---|---|
| Windows (برنامج) | نزّل `Veterinary-Clinic-Setup.exe` من صفحة [Releases](https://github.com/kufvetali-glitch/vetclinicmamangment/releases) وثبّته؛ يتزامن تلقائياً مع الموقع ويعمل دون إنترنت بعد أول تشغيل |
| Windows / macOS / Linux | افتح الرابط في Chrome أو Edge أو Safari أو Firefox، ويمكن تثبيته كتطبيق من زر «تثبيت» في شريط العنوان |
| Android | افتح الرابط في Chrome ← القائمة ← «إضافة إلى الشاشة الرئيسية» (أو ابنِ APK، انظر ANDROID.md) |
| iPhone / iPad | افتح الرابط في Safari ← مشاركة ← «إضافة إلى الشاشة الرئيسية» |

البيانات تُحفظ على الجهاز (IndexedDB) وتُزامَن مع الخادم عند توفّر الاتصال.

## المتطلبات
- قاعدة MongoDB (محلية أو مجانية من [MongoDB Atlas](https://www.mongodb.com/atlas)).
- حساب [Clerk](https://clerk.com) لتسجيل الدخول: فعّل البريد وكلمة المرور وانسخ المفتاحين.

## التشغيل المحلي
1. انسخ `backend/.env.example` إلى `backend/.env` واملأ القيم.
2. شغّل:
   - **Windows:** انقر مرتين على `START.bat`
   - **macOS / Linux:** `chmod +x start.sh && ./start.sh`
   - **Docker (أي نظام):** `docker compose up --build`
3. افتح http://localhost:8001

## النشر على الإنترنت (ليصل إليه أي جهاز)
- **Render (الأسهل):** New ← Blueprint ← اختر هذا المستودع؛ سيقرأ `render.yaml` ويطلب منك `MONGO_URL` ومفاتيح Clerk.
- **أي استضافة تدعم Docker** (Railway, Fly.io, VPS…): ابنِ `Dockerfile` ومرّر متغيرات البيئة نفسها. المنفذ يُقرأ من `PORT`.
- بعد النشر أضف رابط موقعك إلى نطاقات تطبيقك في لوحة Clerk.

## البنية
- `backend/` — FastAPI + MongoDB (يخدم الـ API تحت `/api` والواجهة المبنية من `frontend/dist`).
- `frontend/` — React 19 + Vite + Tailwind، مع Service Worker و manifest.
- `DEVELOPMENT.md` — ملاحظات تقنية للمطورين.

> لا ترفع ملف `backend/.env` إلى أي مكان؛ فهو مستثنى في `.gitignore`.

</div>
