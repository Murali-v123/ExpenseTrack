# ADR 003: Savings Architecture & Concurrency Control

**Status:** Accepted  
**Date:** 2026-12-03

## Context
Direct Mongoose writes across controllers allowed concurrent withdrawals to overdraw savings, general withdrawals to spend goal-allocated funds, and first-time concurrent requests to race on `SavingsControl` creation.

## Decision
1. **Single Writer Service**: All mutations to `Savings` and `SavingsControl` are gated exclusively through `server/services/savingsService.js` (enforced by `savings-writer-scan.test.js`).
2. **Integer-Paise Control Document**: `SavingsControl` tracks `totalPaise` and `allocatedPaise` (`generalPaise = totalPaise - allocatedPaise`) per user.
3. **Mandatory Replica-Set Transactions**: All financial mutations execute inside `session.withTransaction()` and fail closed (`HTTP 503`) on standalone MongoDB without transactions.
4. **First-Write Race Recovery**: `getOrCreateControl` catches duplicate-key (`11000`/`11001`) errors and re-reads the winning control document.
5. **Inconsistent State Flagging**: Ledger corruption is never clamped to zero; `inconsistent: true` preserves actual values and blocks further withdrawals until reconciled.

## Consequences
- Guarantees atomic updates across `Savings`, `SavingsGoal`, and `SavingsControl` under parallel load.
