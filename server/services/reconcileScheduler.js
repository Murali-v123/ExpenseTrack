const { reconcileAllUsers } = require('../scripts/reconcile-savings');

let reconcileInterval = null;

/**
 * Scheduled reconciliation worker (dry-run drift detector).
 * Logs visible errors/warnings if savings ledger drift is ever detected.
 */
function startReconcileCron(intervalMs = 6 * 60 * 60 * 1000, logger = console) {
  if (reconcileInterval) return;

  const runCheck = async () => {
    try {
      const report = await reconcileAllUsers({ fix: false, logger });
      if (report.totalDiscrepancies > 0) {
        logger.error(
          `[ReconcileScheduler] ALERT: ${report.totalDiscrepancies} financial discrepancy(s) found across ${report.usersChecked} user(s).`
        );
      }
      return report;
    } catch (err) {
      logger.error(`[ReconcileScheduler] Scheduled check failed: ${err.message}`);
      return null;
    }
  };

  reconcileInterval = setInterval(runCheck, intervalMs);
  if (reconcileInterval.unref) {
    reconcileInterval.unref();
  }
  return runCheck;
}

function stopReconcileCron() {
  if (reconcileInterval) {
    clearInterval(reconcileInterval);
    reconcileInterval = null;
  }
}

module.exports = { startReconcileCron, stopReconcileCron };
