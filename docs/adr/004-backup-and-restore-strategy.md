# ADR 004: Atomic Backup & Restore Strategy

**Status:** Accepted  
**Date:** 2026-12-03

## Context
Earlier restore logic fell back to non-transactional execution when `startTransaction()` failed, risked data loss if mid-restore writes failed, and silently clamped invalid restored savings balances.

## Decision
1. **Fail-Closed Transactions**: `restoreService.js` requires replica-set transactions and aborts with `HTTP 503` before any delete/insert if transactions are unavailable.
2. **Pre-Write Validation**: `validateBackupPayload()` rejects malformed structures, duplicate IDs, negative/invalid amounts, withdrawals exceeding deposits, goal allocations exceeding net savings, and broken `goalId`/`recurringId` references with `HTTP 400` before touching the database.
3. **Fresh ObjectId Remapping**: All restored records receive fresh ObjectIds while remapping `savings.goalId` and `expense.recurringId`, rebuilding `SavingsControl` in exact integer paise inside the same transaction.

## Consequences
- Failed restores roll back 100%, leaving existing user data untouched.
