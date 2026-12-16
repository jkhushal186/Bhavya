# BHAVYA Firestore Security Specification

## 1. Data Invariants
1. User profile documents at `/users/{userId}` contain PII (`email`) and may only be read or modified by the matching authenticated owner (`request.auth.uid == userId`) or a verified admin.
2. All public catalog collections (`gurus`, `temples`, `events`, `foodSpots`, `devotionals`, `chatMessages`, `liveStreams`) require `visibility == 'public'` on list queries so rules enforce collection boundaries rather than trusting client filters.
3. Subcollections `/temples/{templeId}/ratings/{ratingId}` and `/temples/{templeId}/photos/{photoId}` enforce the Master Gate by verifying the parent temple exists via `get()` and checking `templeId` matches the path variable.
4. All creates must enforce `createdByUid == request.auth.uid` (or `authorUid` / `uploaderUid` / `donorUid` / `hostUid`), `request.auth.token.email_verified == true`, exact key allowlists (`hasAll` + `hasOnly`), string length bounds, and server timestamp equality (`request.time`).
5. Updates are split into explicit action branches using `affectedKeys().hasOnly(...)` and always execute `isValid[Entity](incoming())` first.
6. `donations` records are strictly private to the donor (`donorUid == request.auth.uid`) or verified admin and are immutable once `paymentStatus == 'paid'`.
7. `liveStreams` in terminal `'ended'` state cannot be modified except by verified admins.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Temple Create**: Anonymous user attempts `setDoc(/temples/t1, ...)` -> Denied by `isSignedIn()`.
2. **Unverified Email Spoof**: Signed-in user with `email_verified: false` matching admin email attempts `setDoc(/devotionals/d1, ...)` -> Denied by `isAdmin()` requiring `email_verified == true`.
3. **PII Blanket Read**: Signed-in user A attempts `getDoc(/users/userB)` -> Denied by `isOwner(userId)`.
4. **UID Spoofing on Rating**: User A attempts to create `/temples/t1/ratings/r1` with `authorUid: "userB"` -> Denied by `data.authorUid == request.auth.uid`.
5. **Shadow / Ghost Field Injection**: User A attempts to create a temple with extra field `isOfficialAdmin: true` -> Denied by `data.keys().hasOnly(...)`.
6. **ID Poisoning**: User attempts `setDoc(/temples/${'a'.repeat(300)}, ...)` -> Denied by `isValidId(templeId)`.
7. **Payload Size Exhaustion**: User attempts to create a chat message with 50,000 characters -> Denied by `data.text.size() <= 600`.
8. **Orphaned Subcollection Rating**: User attempts to write `/temples/nonexistent-id/ratings/r1` -> Denied by Master Gate `exists()` check on parent temple.
9. **Rating Out-of-Range Poisoning**: User submits `stars: 99` on `/temples/t1/ratings/r1` -> Denied by `data.stars >= 1 && data.stars <= 5`.
10. **Immutable Field Mutation**: User attempts to update `createdByUid` or `createdAt` on an existing temple -> Denied by `affectedKeys().hasOnly(...)` and immutability checks.
11. **Terminal Live Stream Tampering**: Host attempts to re-open an `'ended'` live stream back to `'live'` -> Denied by terminal state lock (`existing().status != 'ended'`).
12. **Client-Forged Timestamp**: User submits a past `createdAt` timestamp instead of `serverTimestamp()` on `/donations/don1` -> Denied by `incoming().createdAt == request.time`.
