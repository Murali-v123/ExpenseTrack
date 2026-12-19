const mongoose = require('mongoose');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');
const { toPaise, fromPaise, validateAmount } = require('../utils/money');

class SavingsService {
  /**
   * Ensure SavingsControl exists for the user.
   * Safe under concurrent first-request races: catches duplicate-key (11000)
   * and re-reads the winning control document.
   * Never silently clamps negative or over-allocated ledger states to 0.
   */
  async getOrCreateControl(userId, session = null) {
    let query = SavingsControl.findOne({ userId });
    if (session) query = query.session(session);
    let control = await query;

    if (control) {
      return control;
    }

    const aggPipe = Savings.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(userId) } },
      {
        $group: {
          _id: null,
          totalDeposits: {
            $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] },
          },
          totalWithdrawals: {
            $sum: { $cond: [{ $eq: ['$type', 'withdrawal'] }, '$amount', 0] },
          },
        },
      },
    ]);
    if (session) aggPipe.session(session);
    const agg = await aggPipe;

    const goalsQuery = SavingsGoal.find({ userId });
    if (session) goalsQuery.session(session);
    const goals = await goalsQuery;

    const depositsPaise = agg.length > 0 ? toPaise(agg[0].totalDeposits || 0) : 0;
    const withdrawalsPaise = agg.length > 0 ? toPaise(agg[0].totalWithdrawals || 0) : 0;
    const totalPaise = depositsPaise - withdrawalsPaise;
    const allocatedPaise = goals.reduce((sum, g) => sum + toPaise(g.currentAmount || 0), 0);

    let inconsistent = false;
    let inconsistentReason = '';
    if (totalPaise < 0) {
      inconsistent = true;
      inconsistentReason = `Negative savings ledger balance (${totalPaise} paise)`;
    } else if (allocatedPaise < 0) {
      inconsistent = true;
      inconsistentReason = `Negative goal allocation sum (${allocatedPaise} paise)`;
    } else if (totalPaise < allocatedPaise) {
      inconsistent = true;
      inconsistentReason = `Goal allocations (${allocatedPaise} paise) exceed total savings (${totalPaise} paise)`;
    }

    try {
      const [newControl] = await SavingsControl.create(
        [
          {
            userId,
            totalPaise,
            allocatedPaise,
            inconsistent,
            inconsistentReason,
          },
        ],
        session ? { session } : {}
      );
      return newControl;
    } catch (err) {
      // Handle concurrent first-write duplicate key race
      if (err && (err.code === 11000 || err.code === 11001)) {
        let retryQuery = SavingsControl.findOne({ userId });
        if (session) retryQuery = retryQuery.session(session);
        const existing = await retryQuery;
        if (existing) return existing;
      }
      throw err;
    }
  }

  /**
   * Return real-time savings summary in exact integer paise + Rupees
   */
  async getSummary(userId) {
    const [control, agg] = await Promise.all([
      this.getOrCreateControl(userId),
      Savings.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId) } },
        {
          $group: {
            _id: null,
            totalDeposits: {
              $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] },
            },
            totalWithdrawals: {
              $sum: { $cond: [{ $eq: ['$type', 'withdrawal'] }, '$amount', 0] },
            },
          },
        },
      ]),
    ]);

    const totalPaise = control.totalPaise;
    const allocatedPaise = control.allocatedPaise;
    const generalPaise = totalPaise - allocatedPaise;
    const totalDepositsPaise = agg.length > 0 ? toPaise(agg[0].totalDeposits || 0) : 0;
    const totalWithdrawalsPaise = agg.length > 0 ? toPaise(agg[0].totalWithdrawals || 0) : 0;

    const isInconsistent =
      Boolean(control.inconsistent) ||
      totalPaise < 0 ||
      allocatedPaise < 0 ||
      generalPaise < 0;

    return {
      totalPaise,
      allocatedPaise,
      generalPaise,
      totalDeposits: fromPaise(totalDepositsPaise),
      totalWithdrawals: fromPaise(totalWithdrawalsPaise),
      balance: fromPaise(totalPaise),
      totalGoalAllocated: fromPaise(allocatedPaise),
      generalSavings: fromPaise(generalPaise),
      inconsistent: isInconsistent,
      inconsistentReason: control.inconsistentReason || (isInconsistent ? 'Savings balance invariant mismatch detected' : ''),
    };
  }

  /**
   * Execute financial operations strictly within a MongoDB replica-set transaction.
   * Fails closed if transactions are unsupported (no non-transactional fallback).
   */
  async runInTransaction(fn) {
    const session = await mongoose.startSession();
    try {
      const topologyType = session.client?.topology?.description?.type;
      if (topologyType === 'Single') {
        const err = new Error('MongoDB transactions require a replica set. Operation aborted safely.');
        err.status = 503;
        throw err;
      }

      let result;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Assert control document is consistent before permitting withdrawals/allocations.
   */
  assertConsistentControl(control) {
    if (
      control.inconsistent ||
      control.totalPaise < 0 ||
      control.allocatedPaise < 0 ||
      control.totalPaise < control.allocatedPaise
    ) {
      const err = new Error(
        `Savings ledger is inconsistent: ${control.inconsistentReason || 'Run reconciliation before performing this operation.'}`
      );
      err.status = 409;
      throw err;
    }
  }

  /**
   * Deposit funds into general savings or directly allocated to a goal.
   */
  async recordDeposit(userId, { amount, note = '', date = new Date(), goalId = null }) {
    const amountCheck = validateAmount(amount);
    if (!amountCheck.valid) {
      const err = new Error(amountCheck.error);
      err.status = 400;
      throw err;
    }
    const amountPaise = amountCheck.paise;
    const normalizedRupees = amountCheck.amount;

    return this.runInTransaction(async (session) => {
      const control = await this.getOrCreateControl(userId, session);

      let goal = null;
      if (goalId) {
        goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
        if (!goal) {
          const err = new Error('Savings goal not found');
          err.status = 404;
          throw err;
        }

        const goalPaise = toPaise(goal.currentAmount || 0);
        const newGoalPaise = goalPaise + amountPaise;
        goal.currentAmount = fromPaise(newGoalPaise);
        if (goal.targetAmount && newGoalPaise >= toPaise(goal.targetAmount)) {
          goal.status = 'completed';
        }
        await goal.save({ session });

        control.allocatedPaise += amountPaise;
      }

      control.totalPaise += amountPaise;
      if (control.inconsistent && control.totalPaise >= 0 && control.allocatedPaise >= 0 && control.totalPaise >= control.allocatedPaise) {
        control.inconsistent = false;
        control.inconsistentReason = '';
      }
      await control.save({ session });

      const [savings] = await Savings.create(
        [
          {
            userId,
            amount: normalizedRupees,
            type: 'deposit',
            note: (note || '').trim(),
            date: date || new Date(),
            goalId: goalId || null,
          },
        ],
        { session }
      );

      return { savings, control, goal };
    });
  }

  /**
   * Withdraw funds from general savings or from a specific goal.
   */
  async recordWithdrawal(userId, { amount, note = '', date = new Date(), goalId = null }) {
    const amountCheck = validateAmount(amount);
    if (!amountCheck.valid) {
      const err = new Error(amountCheck.error);
      err.status = 400;
      throw err;
    }
    const amountPaise = amountCheck.paise;
    const normalizedRupees = amountCheck.amount;

    return this.runInTransaction(async (session) => {
      const control = await this.getOrCreateControl(userId, session);
      this.assertConsistentControl(control);

      let goal = null;
      if (goalId) {
        goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
        if (!goal) {
          const err = new Error('Savings goal not found');
          err.status = 404;
          throw err;
        }

        const goalPaise = toPaise(goal.currentAmount || 0);
        if (goalPaise < amountPaise) {
          const err = new Error(
            `Withdrawal amount (₹${normalizedRupees}) exceeds current goal balance (₹${fromPaise(goalPaise)})`
          );
          err.status = 400;
          throw err;
        }

        if (control.totalPaise < amountPaise || control.allocatedPaise < amountPaise) {
          const err = new Error('Withdrawal exceeds total or allocated savings balance');
          err.status = 400;
          throw err;
        }

        const newGoalPaise = goalPaise - amountPaise;
        goal.currentAmount = fromPaise(newGoalPaise);
        if (goal.targetAmount && newGoalPaise < toPaise(goal.targetAmount)) {
          goal.status = 'active';
        }
        await goal.save({ session });

        control.allocatedPaise -= amountPaise;
        control.totalPaise -= amountPaise;
      } else {
        const generalPaise = control.totalPaise - control.allocatedPaise;
        if (generalPaise < amountPaise) {
          const err = new Error(
            `Insufficient unallocated savings. Available for general withdrawal: ₹${fromPaise(generalPaise)}`
          );
          err.status = 400;
          throw err;
        }

        control.totalPaise -= amountPaise;
      }

      await control.save({ session });

      const [savings] = await Savings.create(
        [
          {
            userId,
            amount: normalizedRupees,
            type: 'withdrawal',
            note: (note || '').trim(),
            date: date || new Date(),
            goalId: goalId || null,
          },
        ],
        { session }
      );

      return { savings, control, goal };
    });
  }

  /**
   * Allocate funds from general unallocated savings to a goal.
   */
  async allocateToGoal(userId, goalId, amount) {
    const amountCheck = validateAmount(amount);
    if (!amountCheck.valid) {
      const err = new Error(amountCheck.error);
      err.status = 400;
      throw err;
    }
    const amountPaise = amountCheck.paise;
    const normalizedRupees = amountCheck.amount;

    return this.runInTransaction(async (session) => {
      const control = await this.getOrCreateControl(userId, session);
      this.assertConsistentControl(control);

      const generalPaise = control.totalPaise - control.allocatedPaise;
      if (generalPaise < amountPaise) {
        const err = new Error(
          `Insufficient unallocated savings to allocate ₹${normalizedRupees}. Available: ₹${fromPaise(generalPaise)}`
        );
        err.status = 400;
        throw err;
      }

      const goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
      if (!goal) {
        const err = new Error('Savings goal not found');
        err.status = 404;
        throw err;
      }

      const goalPaise = toPaise(goal.currentAmount || 0);
      const newGoalPaise = goalPaise + amountPaise;
      goal.currentAmount = fromPaise(newGoalPaise);
      if (goal.targetAmount && newGoalPaise >= toPaise(goal.targetAmount)) {
        goal.status = 'completed';
      }
      await goal.save({ session });

      control.allocatedPaise += amountPaise;
      await control.save({ session });

      return { control, goal };
    });
  }

  /**
   * Deallocate funds from a goal back to general unallocated savings.
   */
  async deallocateFromGoal(userId, goalId, amount) {
    const amountCheck = validateAmount(amount);
    if (!amountCheck.valid) {
      const err = new Error(amountCheck.error);
      err.status = 400;
      throw err;
    }
    const amountPaise = amountCheck.paise;
    const normalizedRupees = amountCheck.amount;

    return this.runInTransaction(async (session) => {
      const goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
      if (!goal) {
        const err = new Error('Savings goal not found');
        err.status = 404;
        throw err;
      }

      const goalPaise = toPaise(goal.currentAmount || 0);
      if (goalPaise < amountPaise) {
        const err = new Error(
          `Cannot deallocate ₹${normalizedRupees}. Goal current balance is ₹${fromPaise(goalPaise)}`
        );
        err.status = 400;
        throw err;
      }

      const control = await this.getOrCreateControl(userId, session);
      if (control.allocatedPaise < amountPaise) {
        const err = new Error('Invariant violation: allocated savings balance is less than deallocation amount');
        err.status = 409;
        throw err;
      }

      const newGoalPaise = goalPaise - amountPaise;
      goal.currentAmount = fromPaise(newGoalPaise);
      if (goal.targetAmount && newGoalPaise < toPaise(goal.targetAmount)) {
        goal.status = 'active';
      }
      await goal.save({ session });

      control.allocatedPaise -= amountPaise;
      await control.save({ session });

      return { control, goal };
    });
  }

  /**
   * Delete a goal safely: allocated funds in this goal return to general savings.
   */
  async deleteGoal(userId, goalId) {
    return this.runInTransaction(async (session) => {
      const goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
      if (!goal) {
        const err = new Error('Savings goal not found');
        err.status = 404;
        throw err;
      }

      const goalPaise = toPaise(goal.currentAmount || 0);
      const control = await this.getOrCreateControl(userId, session);

      if (control.allocatedPaise < goalPaise) {
        const err = new Error('Invariant violation: control allocated balance is less than goal balance');
        err.status = 409;
        throw err;
      }

      control.allocatedPaise -= goalPaise;
      await control.save({ session });

      await Savings.updateMany({ userId, goalId }, { $set: { goalId: null } }).session(session);
      await SavingsGoal.deleteOne({ _id: goalId, userId }).session(session);

      return { control, deletedGoalId: goalId };
    });
  }

  /**
   * Delete a savings transaction entry (deposit or withdrawal) with balance integrity checks.
   */
  async deleteSavingsEntry(userId, savingsId) {
    return this.runInTransaction(async (session) => {
      const savings = await Savings.findOne({ _id: savingsId, userId }).session(session);
      if (!savings) {
        const err = new Error('Savings transaction not found');
        err.status = 404;
        throw err;
      }

      const control = await this.getOrCreateControl(userId, session);
      const amountPaise = toPaise(savings.amount);

      if (savings.type === 'deposit') {
        if (control.totalPaise < amountPaise) {
          const err = new Error('Cannot delete deposit: would result in negative savings balance');
          err.status = 409;
          throw err;
        }

        if (savings.goalId) {
          const goal = await SavingsGoal.findOne({ _id: savings.goalId, userId }).session(session);
          if (goal) {
            const goalPaise = toPaise(goal.currentAmount || 0);
            if (goalPaise < amountPaise) {
              const err = new Error('Cannot delete deposit: would result in negative goal balance');
              err.status = 409;
              throw err;
            }
            if (control.allocatedPaise < amountPaise) {
              const err = new Error('Invariant violation: allocated balance less than goal deposit amount');
              err.status = 409;
              throw err;
            }
            const newGoalPaise = goalPaise - amountPaise;
            goal.currentAmount = fromPaise(newGoalPaise);
            if (goal.targetAmount && newGoalPaise < toPaise(goal.targetAmount)) {
              goal.status = 'active';
            }
            await goal.save({ session });
            control.allocatedPaise -= amountPaise;
          }
        } else {
          if (control.totalPaise - amountPaise < control.allocatedPaise) {
            const err = new Error(
              'Cannot delete deposit: remaining savings balance would be less than allocated goal commitments'
            );
            err.status = 409;
            throw err;
          }
        }

        control.totalPaise -= amountPaise;
      } else if (savings.type === 'withdrawal') {
        control.totalPaise += amountPaise;

        if (savings.goalId) {
          const goal = await SavingsGoal.findOne({ _id: savings.goalId, userId }).session(session);
          if (goal) {
            const goalPaise = toPaise(goal.currentAmount || 0);
            const newGoalPaise = goalPaise + amountPaise;
            goal.currentAmount = fromPaise(newGoalPaise);
            if (goal.targetAmount && newGoalPaise >= toPaise(goal.targetAmount)) {
              goal.status = 'completed';
            }
            await goal.save({ session });
            control.allocatedPaise += amountPaise;
          }
        }
      }

      await control.save({ session });
      await Savings.deleteOne({ _id: savingsId, userId }).session(session);

      return { control, deletedSavingsId: savingsId };
    });
  }
}

module.exports = new SavingsService();
