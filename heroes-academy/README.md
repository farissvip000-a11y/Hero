# أكاديمية الأبطال | Heroes Academy

تطبيق تعليمي ملعّب للأطفال (Android) — عربي أولًا، يعمل دون إنترنت، بيانات الطفل محلية فقط.

## التشغيل
1. ثبّت Node.js ثم داخل هذا المجلد: `npm install`
2. شغّل: `npx expo start` ثم امسح رمز QR بتطبيق Expo Go على الهاتف.
3. فحص الأنواع: `npm run typecheck`

## بناء APK
- عبر EAS: `npx eas build -p android --profile preview` (يحتاج حساب Expo مجاني).
- أو محليًا بعد `npx expo prebuild` ثم Gradle من مجلد android.

## بنية المشروع
- `app/` الشاشات (كل ملف = شاشة).
- `src/content/` بيانات الدروس JSON — التطوير اليومي هنا.
- `src/engine/` الإتقان والنقاط والأسئلة.
- `src/db/` قاعدة SQLite. `src/theme/` الألوان.
- `templates/` قوالب جاهزة لإضافة درس أو لعبة.

دليل التطوير السهل خطوة بخطوة: `../EXTEND.md`
