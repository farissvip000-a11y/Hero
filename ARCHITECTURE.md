# أكاديمية الأبطال — المرحلة 1: المعمارية وخريطة الشاشات

قرارات ثابتة من برومبت Fariss (2026-12-18): تطبيق Android تعليمي ملعّب لطفل
صف رابع أساس (سوداني) ضعيف الأساسيات، يبدأ من الصفر، عربي أولًا RTL مع إنجليزية،
بدون حسابات/إعلانات/مشتريات، يعمل دون إنترنت، بيانات الطفل محلية فقط.

## التقنية
- React Native + Expo + TypeScript + Expo Router (ملفات = مسارات).
- SQLite (expo-sqlite) لبيانات التعلم؛ AsyncStorage للإعدادات الخفيفة (PIN مجزّأ، حجم الخط، كتم الصوت).
- expo-speech كاحتياط صوتي + نظام Audio Assets بأولوية للتسجيلات البشرية.
- expo-av/expo-audio للمؤثرات؛ Reanimated للحركات؛ Lucide للأيقونات.
- لا API مدفوع ولا خادم: كل المحتوى مضمّن في التطبيق.

## بنية المجلدات
heroes-academy/
  app/                  مسارات الشاشات (Expo Router)
    (child)/            شاشات الطفل
    (parent)/           لوحة ولي الأمر (محمية PIN)
  src/
    content/            بيانات الدروس منفصلة عن الواجهة (JSON/TS)
      arabic/  math/  english/  games/  stories/
    db/                 SQLite: schema + repositories
    engine/             الإتقان، التكرار المتباعد، النقاط، خطة التعلم
    audio/              مدير الصوت: أصل بشري أولًا ثم TTS ثم صمت آمن
    components/         مكونات قابلة لإعادة الاستخدام
    theme/              الألوان والخطوط والمسافات
    i18n/               عربي (أساسي) + إنجليزي، RTL
  assets/               صور وأصوات (تُضاف تدريجيًا)
  tests/                اختبارات المحرك والمحتوى

## نموذج البيانات (SQLite)
- children(id, name, age, grade, avatar_id, created_at)
- skills(id, subject, unit, title, order_index, mastery_threshold)
- lessons(id, skill_id, type, content_json, audio_key)
- attempts(id, child_id, skill_id, correct, response_ms, created_at)
- mastery(child_id, skill_id, score, streak, last_seen, next_review)
- rewards(child_id, xp, coins, stars, level, updated_at)
- achievements(child_id, achievement_id, unlocked_at)
- sessions(id, child_id, started_at, ended_at, seconds)
- assessments(child_id, subject, placed_skill_id, report_json, created_at)

## محرك الإتقان والمراجعة
- إتقان مهارة = 80%+ عبر 8 محاولات متنوعة على جلستين مختلفتين على الأقل.
- خطأ اليوم يرفع أولوية المراجعة غدًا؛ الإتقان يباعد الفواصل (1، 3، 7، 14 يومًا).
- بداية كل جلسة: مراجعة قصيرة (3-5 أسئلة) من المهارات المستحقة.
- الدرس التالي = أول مهارة غير متقنة في مسار المادة بعد اختبار تحديد المستوى.

## النقاط والمستويات
درس 10 XP، اختبار 20، إتقان مهارة 30، تحدي يومي 15. عملة لكل 10 XP.
المستويات: مبتدئ، مستكشف، متعلم، بطل، بطل ذهبي، أسطورة الأكاديمية.
لا عقاب على الغياب، لا آليات إدمانية، مكافآت افتراضية فقط.

## الصوت
أولوية: تسجيل بشري مضمّن ← expo-speech (عربي/إنجليزي) ← بديل بصري.
ملفات صوتية بأسماء ثابتة: ar_letter_ba.mp3, ar_word_bab.mp3... تسمح بإضافة تسجيلات لاحقًا دون تغيير الكود.

## الأمان
PIN لولي الأمر (مجزّأ)، لا موقع/إعلانات/روابط خارجية/محادثات، تصدير تقرير محلي فقط.

## خريطة الشاشات (23)
Splash ← Welcome ← (أول مرة: Profile Setup ← Assessment أو تخطي) ← Home
Home ← Worlds ← Arabic/Math/English World ← Lesson ← Writing/Practice ← Results
Home ← Games Center ← Game ← Results | Daily Challenges | Rewards | Achievements
Home ← Progress Map | Review Center | Profile
Welcome/Home ← Parent PIN ← Parent Dashboard ← Parent Settings
كل زر موصول بوظيفة؛ لا شاشات فارغة ولا روابط وهمية.

## مراحل التنفيذ (11) وتوزيعها
1 معمارية وخريطة شاشات (زولاي — جارية) | 2 إنشاء المشروع والبنية (زولاي)
3 نظام التصميم والواجهات (وكيل التصميم) | 4 قاعدة البيانات والتقدم (وكيل البناء)
5 المحتوى التعليمي (وكلاء المحتوى: عربي/رياضيات/إنجليزي)
6 الألعاب (وكلاء الألعاب) | 7 النقاط والمكافآت (وكيل البناء)
8 لوحة ولي الأمر (وكيل الواجهة) | 9 الصوت والحركات (وكيل الصوت/التصميم)
10 اختبارات وأداء (وكيل الجودة + زولاي) | 11 بناء Android APK والتحقق (زولاي)
