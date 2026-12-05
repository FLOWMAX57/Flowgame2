# إعداد Firebase للحسابات وحفظ المستوى

مرة واحدة في https://console.firebase.google.com (مشروع last-signal-ba7da):

1. **Authentication → Get started → Sign-in method → Email/Password → Enable**
2. **Firestore Database → Create database** (اسم القاعدة `(default)`، وضع Production)
3. **Firestore Database → Rules**، استبدل القواعد بالآتي ثم **Publish**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() {
      return request.auth != null && request.auth.token.email == 'mhmm22321@gmail.com' && request.auth.token.email_verified == true;
    }
    match /config/{id} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /media/{id} {
      allow read: if true;
      allow write: if isAdmin();
    }
    match /players/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

حساب الإدارة لازم يكون إيميله **موثّق** — الدخول بي Google بيوثّقه تلقائياً.
