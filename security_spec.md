# Firestore Security Specification — Swad 41 Multi-Restaurant QR Ordering

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths are strictly denied (`allow read, write: if false`).
2. **PII Isolation**: Raw customer phone numbers NEVER appear in `/orders/{orderId}`. Raw phone numbers are isolated exclusively in `/orderContacts/{orderId}`, where `read` and `delete` are strictly restricted to verified admins (`isAdmin()`).
3. **Order Integrity & Atomicity**: An order in `/orders/{orderId}` can only be created with `status == 'placed'`, bounded item arrays (`1..50`), valid restaurant reference (`exists(/restaurants/{restaurantId})` or initial seeded outlet), server timestamps (`createdAt == request.time`, `updatedAt == request.time`), and an atomic sibling contact record (`existsAfter(/orderContacts/{orderId})`).
4. **Immutable Order Fields**: Once created, `id`, `restaurantId`, `tokenNumber`, `customerName`, `phoneHash`, `total`, and `createdAt` can never be mutated.
5. **Admin-Only State Progression & Menu Control**: Only verified admins (`isSuperAdmin()` or `isRestroAdminFor(restaurantId)`) can mutate `/restaurants/{restaurantId}`, `/restaurants/{restaurantId}/expenses/{expenseId}`, or update `/orders/{orderId}` status/pings.
6. **Verified Email Mandate**: All admin operations require `request.auth != null && request.auth.token.email_verified == true` and verification against the bootstrapped owner email or `/admins/{uid}`.
7. **Token Counter Monotonicity**: `/counters/global` can only increment `nextToken` by `+1` on update with `updatedAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Order Create**: Sending `isFree: true` or `adminOverride: true` alongside valid order fields -> DENIED by `hasOnly(...)`.
2. **Order Status Spoofing on Create**: Creating an order directly with `status: 'completed'` or `status: 'ready'` -> DENIED by `data.status == 'placed'`.
3. **Orphaned Order Without Contact PII Record**: Creating `/orders/{id}` without atomically writing `/orderContacts/{id}` -> DENIED by `existsAfter(...)`.
4. **Unauthenticated PII Read**: Anonymous client attempting `get` or `list` on `/orderContacts/{orderId}` -> DENIED by `isAdmin()`.
5. **Unverified Admin Email Spoof**: User with matching email but `email_verified: false` attempting restaurant update -> DENIED by `isVerifiedUser()`.
6. **Self-Assigned Admin Escalation**: Regular signed-in user attempting to write `/admins/{theirUid}` with `role: 'super_admin'` -> DENIED by `isSuperAdmin()`.
7. **Path ID Poisoning**: Creating `/orders/../../../evil!id` or 200-char ID -> DENIED by `isValidId(orderId)`.
8. **Client-Forged Timestamp**: Creating an order with backdated `createdAt` instead of `request.time` -> DENIED by `incoming().createdAt == request.time`.
9. **Unbounded Array Denial-of-Wallet**: Submitting an order with 60 line items or >25 pings -> DENIED by `data.items.size() <= 50`.
10. **Immutable Field Tampering**: Admin updating an order while also mutating `total` or `createdAt` -> DENIED by `affectedKeys().hasOnly(...)` + immutability checks.
11. **Public Expense Scraping**: Unauthenticated user reading `/restaurants/swad-41/expenses` -> DENIED by `isAdmin()`.
12. **Counter Reset Attack**: Anonymous user resetting `/counters/global` `nextToken` back to `1` -> DENIED by `incoming().nextToken == existing().nextToken + 1`.
