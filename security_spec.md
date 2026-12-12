# ShabdaFun Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Core Data Invariants
1. **Identity Isolation**: A learner can only read/write their own `/users/{userId}`, `/users/{userId}/private/{docId}`, `/users/{userId}/progress/{docId}`, and `/users/{userId}/pronunciationHistory/{attemptId}` documents. No learner can read another learner's email, private profile, arcade state, pronunciation history, or individual exercise attempts.
2. **No Self-Privilege Escalation**: Creating or updating `/users/{userId}` can never set `role: "admin"`. Admin access is strictly verified via `/admins/{uid}` or the verified bootstrapped admin email.
3. **Child Privacy on Leaderboards**: `/leaderboardEntries/{userId}` stores only `nickname`, `ageGroup`, `avatarSeed`, and score totals — never email, real name, or phone number. Queries (`list`) only return entries where `isPublic == true` (or the caller's own doc / bootstrapped admin).
4. **Terminal State Locking on Attempts**: Once `/exerciseAttempts/{attemptId}` reaches `status == "completed"` or `"abandoned"`, non-admin learners cannot alter `score`, `accuracy`, `earnedStars`, `pointsAwarded`, or `responses/{questionId}`.
5. **Relational Master Gate on Question Responses**: A response at `/exerciseAttempts/{attemptId}/responses/{questionId}` can only be written if the parent attempt belongs to `request.auth.uid` and is currently `in_progress`. `firstTryCorrect` is immutable once recorded.
6. **Server-Side Answer Key Validation**: The Express backend verifies Firebase ID tokens cryptographically and computes authoritative `score`, `accuracy`, `earnedStars`, `pointsAwarded`, and an HMAC `verificationToken` against `abhyasaStore` before the attempt is finalized.
7. **Fair Challenge Match Integrity**: Challenge matches enforce identical `questionIds` and `timeLimitSec` for both participants, allow only challenger/opponent reads, prevent self-challenges (`challengerUid != opponentUid`), and lock the match permanently once `completed` or `declined`.
8. **Immutable Pronunciation History & Bounded Arcade Sync**: Pronunciation assessment records in `/users/{userId}/pronunciationHistory/{attemptId}` are append-only (`create` only, no client `update`/`delete`) and scoped to `request.auth.uid`. Cloud arcade progress at `/users/{userId}/progress/arcade` enforces strict array/map/number caps and server timestamps.
9. **Resume Position Separation**: Lightweight learning position checkpoint updates on `/users/{userId}` (Action 3) can only touch resume/streak/sync metadata (`lastActiveSection`, `lastActiveTopicId`, `lastCompletedQuestionIndex`, etc.) and cannot modify scores, stars, or points.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Self-Admin Promotion (`users/{uid}` create)**: `{ "uid": "learner1", "role": "admin", ... }` -> DENIED (`role == 'learner'` enforced).
2. **Shadow Field Injection (`users/{uid}` update)**: `{ "nickname": "Rama", "isSuperAdmin": true, "updatedAt": request.time }` -> DENIED (`hasOnly` rejects unknown keys).
3. **Cross-Learner Profile / Progress Read (`users/learner2/progress/arcade` get)**: Learner 1 attempts to read Learner 2's profile or arcade progress -> DENIED (`userId == request.auth.uid` required).
4. **PII Leak Attempt (`users/learner2/private/account` get)**: Learner 1 reads Learner 2's email -> DENIED.
5. **Email Spoofing Admin Bypass**: Token with `email: "subrahmanyag2000@gmail.com"` and `email_verified: false` reads all users -> DENIED (`email_verified == true` required).
6. **Completed Attempt Score Tampering (`exerciseAttempts/{id}` update)**: Learner updates `score: 25` on an attempt where `existing().status == "completed"` -> DENIED (terminal state lock).
7. **Orphaned Question Response (`exerciseAttempts/fakeId/responses/q1` create)**: Creating a response for a nonexistent or someone else's attempt -> DENIED (Master Gate `get()`).
8. **Score Range Overflow (`exerciseAttempts/{id}` update)**: Setting `score: 999` or `accuracy: 150` -> DENIED (`score <= 25 && accuracy <= 100`).
9. **Opted-Out Learner Scraping (`leaderboardEntries` list)**: Listing entries without `where('isPublic', '==', true)` -> DENIED (`resource.data.isPublic == true` enforced).
10. **Challenge Self-Farming (`challengeMatches/{id}` create)**: `{ "challengerUid": "learner1", "opponentUid": "learner1", ... }` -> DENIED (`opponentUid != request.auth.uid`).
11. **Pronunciation History Tampering (`users/{uid}/pronunciationHistory/{id}` update/delete)**: Learner attempts to edit or delete a past pronunciation attempt -> DENIED (create-only immutability).
12. **Resource Poisoning / ID Injection (`users/<1500-char-id>` create or oversized `learnedWordIds`/`favoriteWordIds`)**: Oversized document ID, `nickname` > 32 chars, `learnedWordIds.size() > 400`, or `favoriteWordIds.size() > 900` -> DENIED (`isValidId` + `.size()` guards).
