const mongoose = require('mongoose');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');

class SavingsService {
  /**
   * Ensure SavingsControl exists for the user. Creates it if missing.
   */
  async getOrCreateControl(userId, session = null) {
    let query = SavingsControl.findOne({ userId });
    if (session) query = query.session(session);
    let control = await query;

    if (!control) {
      // If control document doesn't exist, compute from existing records (for backward compatibility)
      const agg = await Savings.aggregate([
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
      ]).session(session);

      const goals = await SavingsGoal.find({ userId }).session(session);
      const allocatedSum = goals.reduce((sum, g) => sum + (g.currentAmount || 0), 0);

      const deposits = agg.length > 0 ? agg[0].totalDeposits || 0 : 0;
      const withdrawals = agg.length > 0 ? agg[0].totalWithdrawals || 0 : 0;
      const netTotal = Math.max(0, deposits - withdrawals);

      const totalPaise = Math.round(netTotal * 100);
      const allocatedPaise = Math.min(totalPaise, Math.round(allocatedSum * 100));

      const [newControl] = await SavingsControl.create(
        [
          {
            userId,
            totalPaise,
            allocatedPaise,
          },
        ],
        session ? { session } : {}
      );
      control = newControl;
    }

    return control;
  }

  /**
   * Return real-time savings summary in Rupees
   */
  async getSummary(userId) {
    const control = await this.getOrCreateControl(userId);
    const totalPaise = control.totalPaise;
    const allocatedPaise = control.allocatedPaise;
    const generalPaise = totalPaise - allocatedPaise;

    return {
      totalPaise,
      allocatedPaise,
      generalPaise,
      totalDeposits: totalPaise / 100,
      totalWithdrawals: 0, // aggregate detail if needed
      balance: totalPaise / 100,
      totalGoalAllocated: allocatedPaise / 100,
      generalSavings: generalPaise / 100,
      inconsistent: totalPaise < 0 || generalPaise < 0,
    };
  }

  /**
   * Execute financial operations within a MongoDB transaction.
   * In local/isolated test environments without replica sets, wraps in a safe session block.
   */
  async runInTransaction(fn) {
    const session = await mongoose.startSession();
    try {
      let result;
      // Use withTransaction if replica set transactions are supported
      if (session.client && session.client.topology && session.client.topology.description && session.client.topology.description.type !== 'Single') {
        await session.withTransaction(async () => {
          result = await fn(session);
        });
      } else {
        try {
          session.startTransaction();
          result = await fn(session);
          await session.commitTransaction();
        } catch (err) {
          if (session.inTransaction()) {
            await session.abortTransaction();
          }
          throw err;
        }
      }
      return result;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Deposit funds into general savings or directly allocated to a goal.
   */
  async recordDeposit(userId, { amount, note = '', date = new Date(), goalId = null }) {
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      const err = new Error('Deposit amount must be greater than 0');
      err.status = 400;
      throw err;
    }
    const amountPaise = Math.round(numAmount * 100);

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

        const goalPaise = Math.round((goal.currentAmount || 0) * 100);
        const newGoalPaise = goalPaise + amountPaise;
        goal.currentAmount = newGoalPaise / 100;
        if (goal.targetAmount && goal.currentAmount >= goal.targetAmount) {
          goal.status = 'completed';
        }
        await goal.save({ session });

        control.allocatedPaise += amountPaise;
      }

      control.totalPaise += amountPaise;
      await control.save({ session });

      const [savings] = await Savings.create(
        [
          {
            userId,
            amount: numAmount,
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
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      const err = new Error('Withdrawal amount must be greater than 0');
      err.status = 400;
      throw err;
    }
    const amountPaise = Math.round(numAmount * 100);

    return this.runInTransaction(async (session) => {
      const control = await this.getOrCreateControl(userId, session);

      let goal = null;
      if (goalId) {
        // Goal withdrawal: cannot exceed goal's allocated amount or total savings
        goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
        if (!goal) {
          const err = new Error('Savings goal not found');
          err.status = 404;
          throw err;
        }

        const goalPaise = Math.round((goal.currentAmount || 0) * 100);
        if (goalPaise < amountPaise) {
          const err = new Error(
            `Withdrawal amount (₹${numAmount}) exceeds current goal balance (₹${goal.currentAmount})`
          );
          err.status = 400;
          throw err;
        }

        if (control.totalPaise < amountPaise) {
          const err = new Error('Withdrawal exceeds total savings balance');
          err.status = 400;
          throw err;
        }

        const newGoalPaise = goalPaise - amountPaise;
        goal.currentAmount = newGoalPaise / 100;
        if (goal.targetAmount && goal.currentAmount < goal.targetAmount) {
          goal.status = 'active';
        }
        await goal.save({ session });

        control.allocatedPaise -= amountPaise;
        control.totalPaise -= amountPaise;
      } else {
        // General withdrawal: cannot exceed unallocated general savings
        const generalPaise = control.totalPaise - control.allocatedPaise;
        if (generalPaise < amountPaise) {
          const generalRupees = generalPaise / 100;
          const err = new Error(
            `Insufficient unallocated savings. Available for general withdrawal: ₹${generalRupees}`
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
            amount: numAmount,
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
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      const err = new Error('Allocation amount must be greater than 0');
      err.status = 400;
      throw err;
    }
    const amountPaise = Math.round(numAmount * 100);

    return this.runInTransaction(async (session) => {
      const control = await this.getOrCreateControl(userId, session);
      const generalPaise = control.totalPaise - control.allocatedPaise;

      if (generalPaise < amountPaise) {
        const err = new Error(
          `Insufficient unallocated savings to allocate ₹${numAmount}. Available: ₹${generalPaise / 100}`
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

      const goalPaise = Math.round((goal.currentAmount || 0) * 100);
      goal.currentAmount = (goalPaise + amountPaise) / 100;
      if (goal.targetAmount && goal.currentAmount >= goal.targetAmount) {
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
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      const err = new Error('Deallocation amount must be greater than 0');
      err.status = 400;
      throw err;
    }
    const amountPaise = Math.round(numAmount * 100);

    return this.runInTransaction(async (session) => {
      const goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
      if (!goal) {
        const err = new Error('Savings goal not found');
        err.status = 404;
        throw err;
      }

      const goalPaise = Math.round((goal.currentAmount || 0) * 100);
      if (goalPaise < amountPaise) {
        const err = new Error(
          `Cannot deallocate ₹${numAmount}. Goal current balance is ₹${goal.currentAmount}`
        );
        err.status = 400;
        throw err;
      }

      const control = await this.getOrCreateControl(userId, session);

      goal.currentAmount = (goalPaise - amountPaise) / 100;
      if (goal.targetAmount && goal.currentAmount < goal.targetAmount) {
        goal.status = 'active';
      }
      await goal.save({ session });

      control.allocatedPaise = Math.max(0, control.allocatedPaise - amountPaise);
      await control.save({ session });

      return { control, goal };
    });
  }

  /**
   * Delete a goal safely:
   * Allocated funds in this goal return to general unallocated savings.
   * Total savings balance remains completely preserved!
   */
  async deleteGoal(userId, goalId) {
    return this.runInTransaction(async (session) => {
      const goal = await SavingsGoal.findOne({ _id: goalId, userId }).session(session);
      if (!goal) {
        const err = new Error('Savings goal not found');
        err.status = 404;
        throw err;
      }

      const goalPaise = Math.round((goal.currentAmount || 0) * 100);
      const control = await this.getOrCreateControl(userId, session);

      // Return allocated portion to general savings
      control.allocatedPaise = Math.max(0, control.allocatedPaise - goalPaise);
      await control.save({ session });

      // Unlink any savings transactions that referenced this goal so history is preserved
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
      const amountPaise = Math.round(savings.amount * 100);

      if (savings.type === 'deposit') {
        // Reversing deposit decreases totalPaise (and allocatedPaise if linked to goal)
        if (control.totalPaise < amountPaise) {
          const err = new Error('Cannot delete deposit: would result in negative savings balance');
          err.status = 409;
          throw err;
        }

        if (savings.goalId) {
          const goal = await SavingsGoal.findOne({ _id: savings.goalId, userId }).session(session);
          if (goal) {
            const goalPaise = Math.round((goal.currentAmount || 0) * 100);
            if (goalPaise < amountPaise) {
              const err = new Error('Cannot delete deposit: would result in negative goal balance');
              err.status = 409;
              throw err;
            }
            goal.currentAmount = (goalPaise - amountPaise) / 100;
            if (goal.targetAmount && goal.currentAmount < goal.targetAmount) {
              goal.status = 'active';
            }
            await goal.save({ session });
            control.allocatedPaise = Math.max(0, control.allocatedPaise - amountPaise);
          }
        } else {
          // If unlinked deposit, ensure remaining total can cover allocated goals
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
        // Reversing withdrawal adds back to totalPaise (and allocatedPaise if linked to goal)
        control.totalPaise += amountPaise;

        if (savings.goalId) {
          const goal = await SavingsGoal.findOne({ _id: savings.goalId, userId }).session(session);
          if (goal) {
            const goalPaise = Math.round((goal.currentAmount || 0) * 100);
            goal.currentAmount = (goalPaise + amountPaise) / 100;
            if (goal.targetAmount && goal.currentAmount >= goal.targetAmount) {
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
