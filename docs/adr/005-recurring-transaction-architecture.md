# ADR 005: Recurring Transaction Idempotency & Timezone Calendar Math

**Status:** Accepted  
**Date:** 2026-12-03

## Context
A sparse unique index on `{ userId: 1, recurringId: 1, recurringCycleDay: 1 }` still indexed ordinary expenses (`recurringId: null`) because `userId` was present. Additionally, `recurringJob.js` separated duplicate lookup from insertion, and `dateUtils.js` used server-local OS date methods.

## Decision
1. **Partial Unique Index**: `Expense` uses a partial unique index with `partialFilterExpression: { recurringId: { $type: 'objectId' }, recurringCycleDay: { $type: 'string' } }`.
2. **Atomic Worker Claim**: `recurringJob.js` claims due schedules via `Recurring.findOneAndUpdate` matching `nextDueDate` inside a transaction alongside `Expense.create`, catching `11000` safely.
3. **Timezone-Safe Calendar Arithmetic**: `calculateNextRecurringDate` uses `Intl.DateTimeFormat` parts in the user's timezone (`Asia/Kolkata` default) and preserves `anchorDay` (`Jan 31 -> Feb 28/29 -> Mar 31`).

## Consequences
- Ordinary expenses never collide; concurrent workers never double-charge or skip cycles.
