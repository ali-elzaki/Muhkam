# حزمة مُحكَم الكاملة (جاهزة للرفع)

## المحتويات
- `index.html`: النسخة المدمجة من `index (21).html` مع تصحيحات `muhkam-patch2.html` وروابط PWA.
- `manifest.webmanifest`, `icon.svg`, `sw.js`: ملفات PWA للتثبيت والعمل دون اتصال.
- `database.rules.json`: قواعد أمان Firebase Realtime Database.

## خطوات النشر
1. ارفع `index.html` و `manifest.webmanifest` و `icon.svg` و `sw.js` إلى نفس مجلد الاستضافة (مثل GitHub Pages).
2. الصق محتوى `database.rules.json` في Firebase Console -> Realtime Database -> Rules.
3. أضف `mk_staff/{uid}: true` لكل كابتن أو أخصائي تغذية من واقع UID في Authentication.
4. افتح التطبيق في المتصفح وتأكد من تسجيل الدخول، المزامنة، مؤقت الحلبة، والاعتمادات.
