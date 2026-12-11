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
    match /gifts/{gid} {
      allow read: if request.auth != null;
      allow write: if isAdmin();
    }
    match /players/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /playerIds/{pid} {
      allow read: if true;
      allow create: if request.auth != null && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }
    // ---- الملفات الشخصية والأصدقاء (صاحب الـ ID بس يكتب) ----
    function ownsPid(pid) { return request.auth != null && get(/databases/$(database)/documents/playerIds/$(pid)).data.uid == request.auth.uid; }
    match /profiles/{pid} {
      allow read: if true;
      allow write: if ownsPid(pid) && request.resource.data.uid == request.auth.uid;
    }
    match /presence/{pid} {
      allow read: if true;
      allow write: if ownsPid(pid) && request.resource.data.uid == request.auth.uid;
    }
    match /requests/{id} {
      allow create: if request.auth != null && request.resource.data.fromUid == request.auth.uid;
      allow read, delete: if request.auth != null && (resource.data.fromUid == request.auth.uid || resource.data.toUid == request.auth.uid);
      allow update: if request.auth != null && resource.data.toUid == request.auth.uid
                    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status']);
    }
    match /isl_peers/{id} {
      allow read: if request.auth != null;
      // الكتابة لصاحب الوثيقة فقط (أو لو انتهت صلاحيتها > 30 ثانية)، والاسم لازم يطابق الغرفة_الرقم
      allow create, update: if request.auth != null && request.resource.data.uid == request.auth.uid
        && id == request.resource.data.room + '_' + request.resource.data.pid
        && (resource == null || resource.data.uid == request.auth.uid || request.time.toMillis() - resource.data.ts > 30000);
      // الحذف: صاحبها، أو أي لاعب لو وثيقة قديمة (> 60 ثانية) عشان التنظيف
      allow delete: if request.auth != null && (resource.data.uid == request.auth.uid || request.time.toMillis() - resource.data.ts > 60000);
    }
    match /isl_sig/{id} {
      allow create: if request.auth != null && request.resource.data.fromUid == request.auth.uid
        && request.resource.data.data is string && request.resource.data.data.size() < 8000;
      allow read: if request.auth != null && resource.data.toUid == request.auth.uid;
      allow delete: if request.auth != null && (resource.data.toUid == request.auth.uid || resource.data.fromUid == request.auth.uid);
    }
    match /wallets/{uid} {
      allow read: if (request.auth != null && request.auth.uid == uid) || isAdmin();
      allow write: if (request.auth != null && request.auth.uid == uid) || isAdmin();
    }
    match /shop/{id} {
      allow read: if true;
      allow write: if isAdmin();
    }
    // ===== ماب الكلانات =====
    function clanOf(uid) { return get(/databases/$(database)/documents/clan_members/$(uid)).data.clan; }
    function isMember(cid) { return request.auth != null && exists(/databases/$(database)/documents/clan_members/$(request.auth.uid)) && clanOf(request.auth.uid) == cid; }
    function warOpponentOk(wid, cid) {
      let w = get(/databases/$(database)/documents/clan_wars/$(wid)).data;
      return w.ends > request.time.toMillis() && ((w.a == cid && isMember(w.b)) || (w.b == cid && isMember(w.a)));
    }
    function leads(cid) { return request.auth != null && get(/databases/$(database)/documents/clans/$(cid)).data.leader == request.auth.uid; }
    match /clans/{cid} {
      allow read: if request.auth != null;
      // 500 قطعة: p0..p499، والمنشئ هو القائد
      allow create: if request.auth != null && cid.matches('p([0-9]|[1-9][0-9]|[1-4][0-9][0-9])')
        && request.resource.data.leader == request.auth.uid && request.resource.data.name is string && request.resource.data.name.size() <= 14;
      allow update: if request.auth != null && resource.data.leader == request.auth.uid && request.resource.data.leader == resource.data.leader;
      allow delete: if request.auth != null && resource.data.leader == request.auth.uid;
    }
    match /clan_members/{uid} {
      allow read: if request.auth != null;
      // تنضم بنفسك لكلان فاتح، أو تسجل نفسك قائد لكلانك
      allow create, update: if request.auth != null && request.auth.uid == uid && request.resource.data.uid == uid
        && ((request.resource.data.role == 'member' && get(/databases/$(database)/documents/clans/$(request.resource.data.clan)).data.open == '1')
         || (request.resource.data.role == 'leader' && leads(request.resource.data.clan)));
      // تطلع بنفسك، أو القائد يطرد
      allow delete: if request.auth != null && (request.auth.uid == uid || leads(resource.data.clan));
    }
    match /clan_builds/{cid} {
      allow read: if request.auth != null;
      allow write: if isMember(cid) && (request.resource == null || request.resource.data.b.size() < 20000);
      // ضرب مباني العدو وقت الحرب: لاعب من الكلان المعادي بس، والحرب لسه شغالة
      allow update: if request.auth != null && request.resource.data.lastWar is string && request.resource.data.lastWar != ''
        && warOpponentOk(request.resource.data.lastWar, cid)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['b', 'lastWar', 'ts']);
    }
    // خزنة الكلان: سجل تحويلات (إيداع/سحب/تحويل بين الأعضاء)، ما في تعديل ولا حذف
    match /clan_tx/{id} {
      allow read: if request.auth != null;
      allow create: if request.auth != null && isMember(request.resource.data.cid)
        && request.resource.data.amt is int && request.resource.data.amt > 0 && request.resource.data.amt <= 100000
        && ((request.resource.data.kind == 'dep' && request.resource.data.from == 'coins' && request.resource.data.to == request.auth.uid)
          || (request.resource.data.kind == 'wd' && request.resource.data.from == request.auth.uid && request.resource.data.to == 'coins')
          || (request.resource.data.kind == 'pay' && request.resource.data.from == request.auth.uid
              && exists(/databases/$(database)/documents/clan_members/$(request.resource.data.to))
              && clanOf(request.resource.data.to) == request.resource.data.cid));
      allow update, delete: if false;
    }
    match /clan_wars/{id} {
      allow read: if request.auth != null;
      allow create: if leads(request.resource.data.a) && request.resource.data.ka == 0 && request.resource.data.kb == 0;
      // عدّاد القتلى بس، وبيزيد واحد واحد، ومن أعضاء الكلانين
      allow update: if (isMember(resource.data.a) || isMember(resource.data.b))
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['ka', 'kb'])
        && request.resource.data.ka <= resource.data.ka + 1 && request.resource.data.kb <= resource.data.kb + 1
        && request.time.toMillis() < resource.data.ends + 60000;
    }
  }
}
```

**قواعد جديدة (معرّف اللاعب + شحن العملات + المتجر)**: لازم تنشر القواعد الكاملة اللي فوق دي مرة واحدة في Firestore → Rules → Publish، وإلا ميزات "شحن عملات" و"المتجر" في لوحة الإدارة بترفض العمليات برسالة "مرفوض".

حساب الإدارة لازم يكون إيميله **موثّق** — الدخول بي Google بيوثّقه تلقائياً.


**ماب الكلانات**: القواعد فوق فيها جزء «ماب الكلانات» (clans, clan_members, clan_builds, clan_wars). انسخ القواعد الكاملة وانشرها مرة واحدة، وإلا الماب بيقول «قاعدة البيانات رافضة».
