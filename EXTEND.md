# دليل Fariss لتطوير أكاديمية الأبطال بسهولة

القاعدة الذهبية: المحتوى بيانات في `heroes-academy/src/content/`، والشاشات تقرأ البيانات.
أغلب التطوير = تعديل سطر في ملف JSON، دون كتابة كود.

## 1) تغيير كلمة أو مثال لحرف
افتح `src/content/arabic-letters.json`، غيّر `word` أو `emoji` للحرف، احفظ. انتهى.

## 2) إضافة قصة قراءة جديدة
افتح `src/content/stories.json` وانسخ أي قصة وعدّل: العنوان، الجمل، السؤال، الخيارات، الإجابة.
القالب: `templates/lesson-template.json` يوضح شكل أي عنصر جديد.

## 3) إضافة تمارين رياضيات
افتح `src/content/math-exercises.json` وأضف عنصرًا: prompt وanswer وoptions (4 خيارات فيها الصحيح).

## 4) إضافة كلمة إنجليزية أو تعديلها
`src/content/english-letters.json`: عدّل word/emoji للحرف.

## 5) تغيير الألوان
`src/theme/colors.ts`: غيّر أي لون وسيتغير في التطبيق كله.

## 6) إضافة لعبة جديدة (10 دقائق)
1. انسخ `templates/game-screen-template.tsx.txt` إلى `app/games/<اسم>.tsx`.
2. عدّل العنوان والسؤال والبيانات.
3. أضف سطرًا في `games` داخل `src/content/index.ts`.
4. شغّل التطبيق وجرّب: إجابة صحيحة = نقاط.

## 7) إضافة عالم/مادة جديدة
أضف سطرًا في `worlds` داخل `src/content/index.ts` + مجلد شاشة في `app/`.

## 8) التشغيل والبناء
- تشغيل: `npm install` ثم `npx expo start` وامسح QR بـ Expo Go.
- فحص أخطاء: `npm run typecheck`.
- APK: `npx eas build -p android --profile preview`.

## 9) ملفات المحتوى الجديدة
- `harakat.json`: دروس الحركات والمد والتنوين. `arabic-words.json`: 100 كلمة بمستويات.
- `stories.json`: 30 قصة. `english-topics.json`: موضوعات إنجليزية.
- بعد أي تعديل محتوى شغّل: `npm run validate` للتأكد من سلامة البيانات.
- توليد المحتوى من جديد: `python3 scripts/generate-content.py`.

## 10) التطوير بمساعدة زولاي
اكتب لزولاي طلبًا واحدًا واضحًا مثل: «أضف 10 قصص قراءة قصيرة» أو «اعمل لعبة تركيب كلمات»،
وسيعدّل الملفات ويختبر ويسلّمك النتيجة. كل تغيير محفوظ في Git فيمكن الرجوع لأي نسخة.
