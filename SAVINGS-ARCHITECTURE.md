# ExpenseTrack Savings Architecture & Financial Integrity Specification

## Overview
The ExpenseTrack savings system enforces strict double-entry-style mathematical integrity and transactional guarantees. The architecture ensures that user savings cannot be silently lost, desynchronized, or corrupted by concurrent requests, floating-point rounding errors, or partial database writes.

---

## 1. Core Principles

### 1.1 Single Writer Pattern
All mutations to savings records (`Savings`) and savings allocations (`SavingsGoal`) MUST pass through `server/services/savingsService.js`.
- Controllers and routes are prohibited from invoking `Savings.create()`, `Savings.updateOne()`, `SavingsGoal.updateOne({ currentAmount })`, etc. directly.
- Verified continuously via static writer scan test: `server/tests/savings-writer-scan.test.js`.

### 1.2 Integer Paise Arithmetic
- To eliminate floating-point representation anomalies (such as `0.1 + 0.2 === 0.30000000000000004`), all balances inside `SavingsControl` are stored and calculated as integers in **paise** ($1\text{ INR} = 100\text{ paise}$).
- User inputs in Rupees are rounded to integer paise upon entry:
  $$\text{paise} = \text{Math.round}(\text{amount} \times 100)$$
- Outgoing API responses format paise back to Rupees by dividing by 100.

### 1.3 Control Document (`SavingsControl`)
Each user maintains a single, authoritative `SavingsControl` document:
- `userId`: ObjectId reference to `User` (unique index).
- `totalPaise`: Integer $\ge 0$. Total net savings deposits minus withdrawals.
- `allocatedPaise`: Integer $\ge 0$. Sum of all funds currently reserved for active savings goals.
- `generalPaise` (Virtual): $\text{totalPaise} - \text{allocatedPaise}$. Represents liquid, unallocated general savings.

---

## 2. Invariants & Guarantees

The system strictly enforces two fundamental invariants on every mutation:
1. **Non-negative Total**: $\text{totalPaise} \ge 0$
2. **Allocation Solvency**: $\text{totalPaise} \ge \text{allocatedPaise} \implies \text{generalPaise} \ge 0$

Pre-save hooks and service-level checks reject any operation that violates these invariants.

---

## 3. Operations Lifecycle

| Operation | `totalPaise` Impact | `allocatedPaise` Impact | `goal.currentAmount` Impact | Rules / Restrictions |
|---|---|---|---|---|
| **General Deposit** | $+\Delta$ | $0$ | None | Increases general liquid savings. |
| **Goal Deposit** | $+\Delta$ | $+\Delta$ | $+\Delta$ | Allocated directly to goal; total increases. |
| **General Withdrawal** | $-\Delta$ | $0$ | None | Rejected if $\Delta > \text{generalPaise}$. |
| **Goal Withdrawal** | $-\Delta$ | $-\Delta$ | $-\Delta$ | Rejected if $\Delta > \text{goal.currentAmount}$ or $\Delta > \text{totalPaise}$. |
| **Allocate to Goal** | $0$ | $+\Delta$ | $+\Delta$ | Transfers from general savings; rejected if $\Delta > \text{generalPaise}$. |
| **Deallocate from Goal** | $0$ | $-\Delta$ | $-\Delta$ | Returns goal funds to general liquid savings; rejected if $\Delta > \text{goal.currentAmount}$. |
| **Goal Deletion** | $0$ | $-\text{current}$ | Goal removed | Allocated amount returns to general liquid savings. Total savings preserved. |
| **Delete Deposit** | $-\Delta$ | $-\Delta$ (if goal) | $-\Delta$ (if goal) | Rejected with HTTP 409 if reversal would cause negative balance or insolvent goals. |
| **Delete Withdrawal** | $+\Delta$ | $+\Delta$ (if goal) | $+\Delta$ (if goal) | Reverses prior withdrawal; restores balance. |

---

## 4. Concurrency & Transactions
- Every financial mutation executes within a MongoDB transaction (`session.withTransaction`).
- Concurrent withdrawals for the same user are isolated through document-level locking on `SavingsControl`, preventing race conditions and balance overdrafts.

---

## 5. Verification
- `server/tests/savings-writer-scan.test.js`: Guarantees no rogue direct writes exist across controllers or routes.
- `server/tests/savingsService.test.js`: Validates all transactional scenarios, concurrency, overdraft rejection, and goal preservation.
