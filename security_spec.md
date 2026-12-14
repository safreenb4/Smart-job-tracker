# CareerTrack / JobTrack Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership & Verified Identity**: Every read or write to `/users/{userId}` and its subcollections (`/settings/{settingId}`, `/applications/{applicationId}`) requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
2. **Master Gate Parent Existence**: No document under `/users/{userId}/settings/{settingId}` or `/users/{userId}/applications/{applicationId}` may be created or updated unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **No User Enumeration / PII Isolation**: Listing `/users` is forbidden (`allow list: if false;`). Reading `/users/{otherUserId}` is forbidden for non-owners.
4. **Immutable Identity & Timestamps**: `uid` and `createdAt` can never be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Strict Key Allowlists & Bounded Strings**: Every document write validates exact allowed keys (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) and enforces explicit `.size()` bounds on every string field to prevent shadow fields and oversized blob storage.
6. **Path ID Hardening**: All single-document path IDs (`userId`, `settingId`, `applicationId`) must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
7. **Secure List Queries**: `allow list` on `/users/{userId}/applications` requires both `isOwner(userId)` and `resource.data.uid == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile Create**: Creating `/users/u1` with an extra `isAdmin: true` field.
2. **Identity Spoofing on Profile Create**: Authenticated as `u1`, attempting to write `/users/u1` with `uid: "u2"`.
3. **Cross-User PII Read**: Authenticated as `u2`, calling `get(/users/u1)`.
4. **User Directory Scraping**: Authenticated as `u1`, calling `list(/users)`.
5. **Unverified Email Write**: Authenticated with `email_verified: false`, attempting to create `/users/u1`.
6. **Immutable `createdAt` Tampering**: Authenticated as `u1`, updating `/users/u1` with a forged past `createdAt`.
7. **Client-Spoofed `updatedAt` Timestamp**: Updating `/users/u1` with a client timestamp instead of `request.time`.
8. **Oversized Avatar Blob (Denial of Wallet)**: Updating `/users/u1` with a 10KB base64 `avatarUrl` exceeding `maxLength: 512`.
9. **Path ID Poisoning**: Creating `/users/u1/applications/../../../bad$id` or a 200-character document ID.
10. **Orphaned Subcollection Write (Master Gate Bypass)**: Creating `/users/u1/applications/app-1` when `/users/u1` does not exist.
11. **Invalid Enum Status Injection**: Updating `/users/u1/applications/app-1` with `status: "Hired-Bypass"`.
12. **Shadow Update on Application**: Updating `/users/u1/applications/app-1` with whitelisted `status` plus ghost key `verifiedByAdmin: true`.
