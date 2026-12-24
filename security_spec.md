# Security Specification — رسائلنا ❤️ (Private 2-Person Chat)

## 1. Data Invariants
1. Only the verified owner account (`kkoh2009h@gmail.com`, `email_verified == true`) may create `conversations/main`, invite or replace `partnerEmail`, or reset `partnerUid`.
2. Listing `/conversations` is unconditionally denied (`allow list: if false`) so no outsider can enumerate rooms.
3. Reading `conversations/main` is restricted to:
   - `ownerUid == request.auth.uid` (with verified email),
   - `partnerUid == request.auth.uid` (with verified email), or
   - the currently invited partner whose `request.auth.token.email == existing().partnerEmail` and `email_verified == true` (while claiming).
4. Claiming the partner slot (`partnerUid`) is allowed once, only when `existing().partnerUid == ''`, `existing().status == 'waiting_partner'`, and `request.auth.token.email == existing().partnerEmail` with `email_verified == true`.
5. Every read, list, create, update, and delete under `/conversations/{convId}/messages/{messageId}` enforces the Master Gate against `/conversations/{convId}` (`isRoomMember(convId)`).
6. Messages must start with `status == 'sent'`, `senderUid == request.auth.uid`, valid `senderRole` matching the parent document, and `createdAt == updatedAt == request.time`.
7. Only the recipient (`existing().senderUid != request.auth.uid`) may transition message `status` (`sent -> delivered`, `sent -> read`, `delivered -> read`). Once `read`, the message status is terminal and locked against further updates.
8. Only the message sender or the room owner may delete a message.
9. All string fields enforce explicit `.size()` bounds and document IDs match `^[a-zA-Z0-9_\-]+$`.
10. No shadow fields are permitted on create (`hasAll` + `hasOnly`) or update (`diff().affectedKeys().hasOnly(...)`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read**: `GET /conversations/main/messages` with `auth = null` -> `PERMISSION_DENIED`.
2. **Stranger read/list**: Verified third-party Google user calls `LIST /conversations/main/messages` -> `PERMISSION_DENIED`.
3. **Room enumeration**: Authenticated user calls `LIST /conversations` -> `PERMISSION_DENIED`.
4. **Email spoofing (unverified email)**: User claims `email: 'kkoh2009h@gmail.com'` with `email_verified: false` -> `PERMISSION_DENIED`.
5. **Shadow field on message create**: Authorized member adds `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
6. **Sender impersonation**: Partner tries creating message with `senderUid: ownerUid` -> `PERMISSION_DENIED`.
7. **Role spoofing**: Partner sends `senderRole: 'owner'` -> `PERMISSION_DENIED`.
8. **Fake initial read receipt**: Sender creates message with `status: 'read'` -> `PERMISSION_DENIED`.
9. **Self-mark read**: Sender tries updating own message from `'sent'` to `'read'` -> `PERMISSION_DENIED`.
10. **Message text overwrite / terminal bypass**: Recipient tries modifying `text` or flipping `'read'` back to `'sent'` -> `PERMISSION_DENIED`.
11. **Oversized payload / ID poisoning**: Create message with `text` > 2000 chars or `messageId` with invalid characters / > 128 chars -> `PERMISSION_DENIED`.
12. **Client timestamp forgery**: Create message with hardcoded `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
