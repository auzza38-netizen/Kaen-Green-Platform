# Firestore Security Specification (KAEN GREEN Workspace)

## 1. Data Invariants
- Every document in `/users/{userId}` can only be read by its owner (matching `uid` or verified `email`) or an approved Admin / Master Admin (`auzza38@gmail.com`).
- Non-master users registering themselves MUST use `userId == request.auth.uid`, `email == request.auth.token.email`, `email_verified == true`, `role == 'member'`, `isMasterAdmin == false`, `approved == false`, and `suspended == false`.
- Operational collections (`/products`, `/customers`, `/suppliers`, `/documents`, `/movements`) require `isAdmin()` or `isApprovedMember()` (`approved == true && suspended == false`).
- `createdAt` is immutable on update and must equal `request.time` on creation.
- `documents` reaching terminal state `'DELIVERED'` or `'CANCELLED'` cannot be modified by non-admins.
- `movements` are append-only audit records (`allow update, delete: if false` except Master Admin cleanup).

## 2. The Dirty Dozen Rejection Payloads
1. Unauthenticated `get`/`list`/`create` on `/users/u1` -> PERMISSION_DENIED.
2. Self-privilege escalation: user creates `/users/{uid}` with `role: 'admin'`, `isMasterAdmin: true`, or `approved: true` -> PERMISSION_DENIED.
3. Unverified email spoofing: token with `email: 'auzza38@gmail.com'` and `email_verified: false` -> PERMISSION_DENIED.
4. Cross-user PII read: signed-in member requests `get` on another user's `/users/{otherId}` -> PERMISSION_DENIED.
5. Unscoped user list scraping: non-admin runs `list` on `/users` without filtering to own `uid`/`email` -> PERMISSION_DENIED.
6. Self-approval update: member updates own `/users/{uid}` changing `approved: true` or `allowedTabs` -> PERMISSION_DENIED.
7. Ghost field shadow write on `/users/{uid}` with unexpected key `isVerified: true` -> PERMISSION_DENIED.
8. Unapproved member reading `/products` or `/documents` -> PERMISSION_DENIED.
9. Path ID poisoning with oversized or special-character ID (`id` > 128 chars or containing spaces) -> PERMISSION_DENIED.
10. Timestamp spoofing: `create` on `/products/{id}` with backdated `createdAt` (`!= request.time`) -> PERMISSION_DENIED.
11. Terminal state tampering: non-admin updating `/documents/{docId}` after `deliveryStatus == 'DELIVERED'` -> PERMISSION_DENIED.
12. Owner UID spoofing: creating `/customers/{id}` with `ownerUid != request.auth.uid` -> PERMISSION_DENIED.
