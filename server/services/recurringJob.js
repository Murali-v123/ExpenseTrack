const { Recurring } = require('../models/Recurring');
const { Expense } = require('../models/Expense');
const User = require('../models/User');
const { calculateNextRecurringDate, getZonedDateString } = require('../utils/dateUtils');

/**
 * Idempotent Recurring Payment Automation (Addendum 4)
 * When RECURRING_AUTORUN=true, runs an idempotent job with unique index
 * (userId, recurringId, recurringCycleDay) ensuring zero duplicate payments.
 */
async function processDueRecurringSchedules() {
  const now = new Date();

  // Find all active recurring rules that have reached nextDueDate
  const dueSchedules = await Recurring.find({
    status: 'active',
    nextDueDate: { $lte: now },
  });

  let processedCount = 0;

  for (const schedule of dueSchedules) {
    try {
      const user = await User.findById(schedule.userId).select('timezone');
      const timezone = user?.timezone || 'Asia/Kolkata';
      const cycleDay = getZonedDateString(schedule.nextDueDate, timezone);

      // Check if duplicate already exists
      const existing = await Expense.findOne({
        userId: schedule.userId,
        recurringId: schedule._id,
        recurringCycleDay: cycleDay,
        isDeleted: { $ne: true },
      });

      if (!existing) {
        await Expense.create({
          userId: schedule.userId,
          title: schedule.title,
          amount: schedule.amount,
          category: schedule.category,
          paymentMethod: schedule.paymentMethod || 'UPI',
          date: schedule.nextDueDate,
          recurringId: schedule._id,
          recurringCycleDay: cycleDay,
          notes: `Auto-recorded recurring (${schedule.frequency})` + (schedule.notes ? ` - ${schedule.notes}` : ''),
        });
        processedCount++;
      }

      // Advance nextDueDate with anchor-day preservation
      schedule.lastProcessedDate = schedule.nextDueDate;
      schedule.nextDueDate = calculateNextRecurringDate(
        schedule.nextDueDate,
        schedule.frequency,
        schedule.anchorDay
      );
      await schedule.save();
    } catch (err) {
      if (err.code === 11000) {
        // Unique index prevented duplicate execution
        continue;
      }
      console.error(`[RecurringJob] Error processing recurring ${schedule._id}:`, err.message);
    }
  }

  return processedCount;
}

let cronInterval = null;

function startRecurringCron(intervalMs = 60 * 60 * 1000) {
  if (cronInterval) return;
  console.log('[RecurringJob] Automated recurring scheduler initialized (RECURRING_AUTORUN=true)');
  // Process immediately on boot
  processDueRecurringSchedules().catch((err) =>
    console.error('[RecurringJob] Boot check error:', err.message)
  );

  // Then periodically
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
