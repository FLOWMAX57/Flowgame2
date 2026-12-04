# إعداد Firebase للحسابات وحفظ المستوى

مرة واحدة في https://console.firebase.google.com (مشروع last-signal-ba7da):

1. **Authentication → Get started → Sign-in method → Email/Password → Enable**
2. **Firestore Database → Create database** (اسم القاعدة `(default)`، وضع Production)
3. **Firestore Database → Rules**، استبدل القواعد بالآتي ثم **Publish**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /players/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```
