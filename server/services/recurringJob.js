const mongoose = require('mongoose');
const { Recurring } = require('../models/Recurring');
const { Expense } = require('../models/Expense');
const User = require('../models/User');
const { calculateNextRecurringDate, getZonedDateString } = require('../utils/dateUtils');

/**
 * Idempotent & Concurrency-Safe Recurring Payment Automation
 * Uses MongoDB transactions + atomic findOneAndUpdate claim on nextDueDate
 * + partial unique index (userId, recurringId, recurringCycleDay) so two
 * concurrent workers can never generate duplicate expenses or skip periods.
 */
async function processDueRecurringSchedules() {
  const now = new Date();

  const dueSchedules = await Recurring.find({
    status: 'active',
    nextDueDate: { $lte: now },
  }).lean();

  let processedCount = 0;

  for (const schedule of dueSchedules) {
    const session = await mongoose.startSession();
    try {
      const topologyType = session.client?.topology?.description?.type;
      if (topologyType === 'Single') {
        throw new Error('MongoDB replica set transactions required for recurring worker.');
      }

      await session.withTransaction(async () => {
        const user = await User.findById(schedule.userId).select('timezone').session(session);
        const timezone = user?.timezone || 'Asia/Kolkata';

        const dueDate = new Date(schedule.nextDueDate);
        const cycleDay = getZonedDateString(dueDate, timezone);
        const nextDue = calculateNextRecurringDate(dueDate, schedule.frequency, schedule.anchorDay, timezone);

        // Atomically claim this exact occurrence by matching current nextDueDate
        const claimed = await Recurring.findOneAndUpdate(
          {
            _id: schedule._id,
            status: 'active',
            nextDueDate: schedule.nextDueDate,
          },
          {
            $set: {
              lastProcessedDate: dueDate,
              nextDueDate: nextDue,
            },
          },
          { new: true, session }
        );

        if (!claimed) {
          // Another concurrent worker already claimed and advanced this schedule
          return;
        }

        // Insert Expense protected by partial unique index (userId, recurringId, recurringCycleDay)
        await Expense.create(
          [
            {
              userId: schedule.userId,
              title: schedule.title,
              amount: schedule.amount,
              category: schedule.category,
              paymentMethod: schedule.paymentMethod || 'UPI',
              date: dueDate,
              recurringId: schedule._id,
              recurringCycleDay: cycleDay,
              notes:
                `Auto-recorded recurring (${schedule.frequency})` +
                (schedule.notes ? ` - ${schedule.notes}` : ''),
            },
          ],
          { session }
        );

        processedCount++;
      });
    } catch (err) {
      if (err && err.code === 11000) {
        // Unique index prevented duplicate execution
        continue;
      }
      console.error(`[RecurringJob] Error processing recurring ${schedule._id}:`, err.message);
    } finally {
      await session.endSession();
    }
  }

  return processedCount;
}

let cronInterval = null;

function startRecurringCron(intervalMs = 60 * 60 * 1000) {
  if (cronInterval) return;
  console.log('[RecurringJob] Automated recurring scheduler initialized (RECURRING_AUTORUN=true)');
  processDueRecurringSchedules().catch((err) =>
    console.error('[RecurringJob] Boot check error:', err.message)
  );

  cronInterval = setInterval(() => {
    processDueRecurringSchedules().catch((err) =>
      console.error('[RecurringJob] Interval check error:', err.message)
    );
  }, intervalMs);

  if (cronInterval.unref) {
    cronInterval.unref();
  }
}

function stopRecurringCron() {
  if (cronInterval) {
    clearInterval(cronInterval);
    cronInterval = null;
  }
}

module.exports = {
  processDueRecurringSchedules,
  startRecurringCron,
  stopRecurringCron,
};
