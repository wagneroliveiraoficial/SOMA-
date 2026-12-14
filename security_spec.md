# SOMAÊ — Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants

1. **Strict Ownership & PII Isolation**: Every document lives under `/users/{userId}` and can ONLY be read, listed, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`. No blanket `isSignedIn()` reads exist anywhere.
2. **Master Gate Parent Sync**: Access to every subcollection (`challenges`, `deposits`, `goals`, `goalContributions`) requires the parent `/users/{userId}` document to exist (verified via `exists()`), ensuring instant revocation if the profile is removed.
3. **Referential Integrity**:
   - A `Deposit` cannot be created unless `/users/{userId}/challenges/{challengeId}` exists (`exists()`).
   - A `GoalContribution` cannot be created unless `/users/{userId}/goals/{goalId}` exists (`exists()`).
4. **Integer Cents & Monetary Bounds**: All monetary fields (`targetAmountCents`, `savedAmountCents`, `amountCents`, `currentAmountCents`, `monthlyTargetCents`, etc.) must be strict `int` values within `[0, 100000000000]` (or `> 0` for targets and deposits). Floats, negatives, and strings are rejected.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain unchanged on update. `updatedAt` must equal `request.time` on create and update. `uid`/`userId` is immutable after creation.
6. **Terminal State Locking**: Once a `Challenge` or `Goal` transitions to `status == 'completed'`, no subsequent updates are allowed (only deletion by owner is permitted).
7. **Path ID & Payload Boundary Hardening**: Every single-document operation validates `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), every string enforces explicit `.size()` bounds, `customAmountsCents` is capped at `<= 60` integer items, and shadow/ghost fields are blocked via `hasAll` + `hasOnly` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Action | Expected Result |
|---|---------------|-------------|------------------------------|-----------------|
| 1 | Cross-User PII Read | `/users/victim_uid` | Authenticated as `attacker_uid` calling `getDoc` | `PERMISSION_DENIED` |
| 2 | Unverified Email Write | `/users/user_a/challenges/ch_1` | `email_verified: false` creating challenge | `PERMISSION_DENIED` |
| 3 | Identity Spoofing | `/users/user_a/challenges/ch_1` | `{ userId: "victim_uid", ... }` | `PERMISSION_DENIED` |
| 4 | Shadow / Ghost Field Injection | `/users/user_a` | `{ ..., isAdmin: true }` on create or update | `PERMISSION_DENIED` |
| 5 | Client-Forged Timestamp | `/users/user_a/challenges/ch_1` | `{ createdAt: Timestamp(2020-01-01) }` | `PERMISSION_DENIED` |
| 6 | Float / Negative Monetary Value | `/users/user_a/deposits/dep_1` | `{ amountCents: -500 }` or `{ amountCents: 10.55 }` | `PERMISSION_DENIED` |
| 7 | Orphaned Deposit | `/users/user_a/deposits/dep_1` | `{ challengeId: "nonexistent_ch", ... }` | `PERMISSION_DENIED` |
| 8 | Terminal State Tampering | `/users/user_a/challenges/completed_ch` | Updating `status` from `'completed'` back to `'active'` | `PERMISSION_DENIED` |
| 9 | Immutable Field Modification | `/users/user_a/challenges/ch_1` | Updating `createdAt` or `userId` | `PERMISSION_DENIED` |
| 10 | Resource Poisoning (1MB String / Bad ID) | `/users/user_a/challenges/bad$id` | ID with illegal chars or `name` > 100 chars | `PERMISSION_DENIED` |
| 11 | Array Flooding / Type Poisoning | `/users/user_a/challenges/ch_1` | `customAmountsCents: ["100"]` or 61 items | `PERMISSION_DENIED` |
| 12 | Unscoped List Query Scraping | `/users/victim_uid/deposits` | Authenticated as `attacker_uid` calling `getDocs` | `PERMISSION_DENIED` |
