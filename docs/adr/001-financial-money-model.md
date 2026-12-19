# ADR 001: Financial Money Model & Integer Paise Arithmetic

**Status:** Accepted  
**Date:** 2026-12-03

## Context
JavaScript IEEE-754 floating-point arithmetic introduces precision drift (`0.1 + 0.2 === 0.30000000000000004`). Previously, controllers also clamped negative balances and overspent budgets to `0` via `Math.max(0, ...)`, hiding real deficits and invariant violations.

## Decision
1. **Integer Paise Arithmetic**: All internal sums, subtractions, and invariant checks convert stored Rupee amounts to integer paise (`1 INR = 100 paise`) via `toPaise()` and convert back via `fromPaise()` in `server/utils/money.js`.
2. **Backward Compatibility**: Existing MongoDB `Expense`, `Income`, `Savings`, `SavingsGoal`, and `Budget` documents continue storing 2-decimal Rupee numbers so zero destructive data migration is required.
3. **No Silent Clamping**: `availableBalance`, `remainingBudget`, and `netSavings` preserve authentic negative values when expenses exceed income/budget or withdrawals exceed deposits.
4. **Financial Independence**: `Available Balance = Monthly Income − Monthly Expenses`. Savings deposits/withdrawals never alter Monthly Available Balance.

## Consequences
- Eliminates floating-point rounding drift in ledger balances and analytics.
- Deficits and budget overruns are surfaced transparently instead of masked as zero.
