# إعداد Firebase للحسابات وحفظ المستوى

مرة واحدة في https://console.firebase.google.com (مشروع mb3-mayiram):

1. **Authentication → Sign-in method → Email/Password → Enable**
2. **Realtime Database → Rules**: أضف العقدة `lastsignal` **جوا** `rules` الموجودة، وما تمسح قواعدك التانية:

```json
"lastsignal": {
  "users": {
    "$uid": {
      ".read": "auth != null && auth.uid === $uid",
      ".write": "auth != null && auth.uid === $uid"
    }
  }
}
```

تنبيه: لو في أعلى `rules` سطر `".read": true` أو `".write": true`، فهو بيفتح كل القاعدة لأي زول، والقاعدة الفوق ما بتقفلها.

المشروع مشترك مع تطبيق الموسيقى، فالمستخدمين في Authentication بيكونوا نفس القائمة.
