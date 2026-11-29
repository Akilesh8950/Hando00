# Hando Security Specification (`security_spec.md`)

## 1. Data Invariants
1. A shop workspace (`/shops/{shopId}`) can only be read or written by the verified authenticated owner (`request.auth.uid == shopId`), with `ownerId == request.auth.uid`.
2. Customer PII (`phone`, `maskedPhone`, `area`, `note`) and shop PII (`phone`, `address`) are strictly owner-isolated — never readable by any other authenticated or unauthenticated user.
3. Every subcollection document (`/customers/{customerId}`, `/items/{itemId}`, `/staff/{staffId}`) requires `isValidId()` on path parameters and validates parent ownership via `get(/databases/$(database)/documents/shops/$(shopId)).data.ownerId == request.auth.uid`.
4. Every CounterItem creation verifies via `exists()` that its referenced `customerId` exists under `/shops/{shopId}/customers/{customerId}` (zero orphaned items).
5. `createdAt` and `ownerId` are immutable across updates; `createdAt == request.time` on create and `updatedAt == request.time` on update.
6. Delivered CounterItems (`status == 'delivered'`) are terminally locked against subsequent edits.
7. List queries on subcollections enforce `resource.data.ownerId == request.auth.uid` directly in `allow list` without `get()` lookups.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /shops/uidA/items/item-041` with `auth = null`.
2. **Cross-tenant get**: `GET /shops/uidA/customers/cust-1` with `auth.uid = 'uidB'`.
3. **Unverified email write**: `CREATE /shops/uidB` with `auth.uid = 'uidB'`, `email_verified = false`, `sign_in_provider = 'password'`.
4. **Identity spoofing**: `CREATE /shops/uidA/customers/cust-9` with `ownerId = 'uidB'` while `auth.uid = 'uidA'`.
5. **Shadow / ghost field**: `CREATE /shops/uidA/items/item-99` adding unexpected `isAdmin: true`.
6. **ID poisoning**: `CREATE /shops/uidA/items/bad$id..1500chars` failing `isValidId()`.
7. **Orphaned item**: `CREATE /shops/uidA/items/item-99` referencing non-existent `customerId: 'missing-cust'`.
8. **Type / boundary poisoning**: `UPDATE /shops/uidA/items/item-041` setting `product` to a 500-char string or boolean.
9. **Array flooding**: `CREATE /shops/uidA/items/item-99` with `timeline` of 25 entries (`> 20`).
10. **Client-forged timestamp**: `CREATE /shops/uidA/customers/cust-9` with `createdAt` not equal to `request.time`.
11. **Terminal state bypass**: `UPDATE /shops/uidA/items/item-018` (`status == 'delivered'`) attempting to revert `status` to `'ready'`.
12. **Blanket list scraping**: `LIST /shops/uidA/customers` without `where('ownerId', '==', auth.uid)` by `'uidB'`.
