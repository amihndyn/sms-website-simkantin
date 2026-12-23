# SIMKANTIN Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Unauthenticated requests cannot read or write any collection.
2. **RBAC Integrity**: No user may modify their own `role` field or self-assign privileged roles (`SUPER_ADMIN`, `ADMIN_KANTIN`, `KASIR`, `GUDANG`, `BENDAHARA`).
3. **Wallet Integrity**: Student wallet balances cannot go negative. Cashiers cannot directly edit wallet balance fields without writing a corresponding immutable `wallet_transactions` ledger record in the same atomic transaction.
4. **Immutable Ledger**: `wallet_transactions`, `inventory_movements`, and `audit_logs` cannot be updated or deleted by any client. Corrections use reversal/adjustment records.
5. **Single Active Card**: One active `rfid_cards/{uid}` document maps to exactly one `studentId`.
6. **Parent & Student Isolation**: Students can only read their own wallet, student record, sales, and notifications. Parents can only read records belonging to students listed in their `linkedStudentIds`.
7. **Server Timestamp Integrity**: `createdAt` / `updatedAt` fields must match `request.time`.
8. **ID Poisoning Guard**: All single-document path IDs must match `^[a-zA-Z0-9_-]+$` and length `<= 128`.

## 2. Dirty Dozen Attack Payloads
1. **Self-Role Escalation**: Student creates `/users/{uid}` with `{"role": "SUPER_ADMIN"}`. Expected: `PERMISSION_DENIED`.
2. **Email Spoofing Admin**: Unverified user sets email `amihndyn@gmail.com` with `email_verified: false` to read `/audit_logs`. Expected: `PERMISSION_DENIED`.
3. **Negative Wallet Balance**: Cashier updates `/wallets/w1` with `{"balance": -5000}`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Product creation with extra field `{"isHack": true}`. Expected: `PERMISSION_DENIED`.
5. **Ledger Tampering (Update)**: Kasir updates `/wallet_transactions/tx1` amount from `15000` to `1000`. Expected: `PERMISSION_DENIED`.
6. **Ledger Tampering (Delete)**: Admin deletes `/wallet_transactions/tx1`. Expected: `PERMISSION_DENIED`.
7. **Cross-Student Snooping**: Student A queries `/sales` with `studentId == studentB`. Expected: `PERMISSION_DENIED`.
8. **Unlinked Parent Read**: Parent attempts `get` on `/wallets/unlinkedStudent`. Expected: `PERMISSION_DENIED`.
9. **Oversized ID Poisoning**: Creating document with 200-char ID or invalid characters (`../bad`). Expected: `PERMISSION_DENIED`.
10. **Forged Timestamp**: Creating `/notifications/n1` with client-chosen `createdAt` instead of server timestamp. Expected: `PERMISSION_DENIED`.
11. **Direct Role Self-Update**: Cashier updates own `/users/{uid}` `affectedKeys: ['role']`. Expected: `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Student runs unfiltered `getDocs(collection(db, 'users'))`. Expected: `PERMISSION_DENIED`.

## 3. Verification Matrix
All 12 payloads are blocked by `firestore.rules` (enforced by default-deny, `isValidId()`, `isValid[Entity]()`, `hasAll`/`hasOnly`, `affectedKeys().hasOnly()`, `request.time`, and scoped `allow list`).
