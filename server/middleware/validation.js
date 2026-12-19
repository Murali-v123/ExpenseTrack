const { body, param, query, validationResult } = require('express-validator');
const { validateAmount, isValidObjectId, parseValidDate } = require('../utils/money');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
    }));
    return res.status(400).json({
      success: false,
      message: errorMessages[0].message,
      errors: errorMessages,
    });
  }
  next();
};

// Shared reusable validators
const positiveMoneyValidator = (label = 'Amount') => (value) => {
  const result = validateAmount(value);
  if (!result.valid) {
    throw new Error(`${label}: ${result.error}`);
  }
  return true;
};

const nonNegativeMoneyValidator = (label = 'Amount') => (value) => {
  const result = validateAmount(value, { allowZero: true });
  if (!result.valid) {
    throw new Error(`${label}: ${result.error}`);
  }
  return true;
};

const validDateValidator = (label = 'Date') => (value) => {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string' && !(value instanceof Date)) {
    throw new Error(`${label} must be a valid date string`);
  }
  if (!parseValidDate(value)) {
    throw new Error(`${label} is not a valid date`);
  }
  return true;
};

const idParamValidation = [
  param('id').isMongoId().withMessage('Invalid resource ID format'),
  validate,
];

const monthYearQueryValidation = [
  query('month').optional({ values: 'falsy' }).isInt({ min: 1, max: 12 }).withMessage('Month must be between 1 and 12'),
  query('year').optional({ values: 'falsy' }).isInt({ min: 1900, max: 2100 }).withMessage('Year must be between 1900 and 2100'),
];

// 1. Auth Validations
const registerValidation = [
  body('name')
    .isString().withMessage('Name must be a string')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ max: 50 }).withMessage('Name cannot exceed 50 characters'),
  body('email')
    .isString().withMessage('Email must be a string')
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .isLength({ max: 120 }).withMessage('Email is too long'),
  body('password')
    .isString().withMessage('Password must be a string')
    .isLength({ min: 8, max: 128 }).withMessage('Password must be between 8 and 128 characters'),
  body('confirmPassword')
    .optional({ values: 'falsy' })
    .isString().withMessage('Confirm password must be a string'),
  body('currency')
    .optional({ values: 'falsy' })
    .isString().trim().isLength({ min: 2, max: 6 }).withMessage('Invalid currency code'),
  body('openingBalance')
    .optional({ values: 'falsy' })
    .custom(nonNegativeMoneyValidator('Opening balance')),
  body('timezone')
    .optional({ values: 'falsy' })
    .isString().trim().isLength({ max: 80 }).withMessage('Invalid timezone'),
  validate,
];

const loginValidation = [
  body('email')
    .isString().withMessage('Email must be a string')
    .trim()
    .isEmail().withMessage('Please provide a valid email address'),
  body('password')
    .isString().withMessage('Password must be a string')
    .notEmpty().withMessage('Password is required'),
  validate,
];

const updateProfileValidation = [
  body('name').optional({ values: 'falsy' }).isString().trim().isLength({ min: 1, max: 50 }).withMessage('Name must be 1 to 50 characters'),
  body('email').optional({ values: 'falsy' }).isString().trim().isEmail().withMessage('Please provide a valid email address'),
  body('currency').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 6 }).withMessage('Invalid currency code'),
  body('openingBalance').optional({ values: 'falsy' }).custom(nonNegativeMoneyValidator('Opening balance')),
  body('timezone').optional({ values: 'falsy' }).isString().trim().isLength({ max: 80 }).withMessage('Invalid timezone'),
  validate,
];

const openingBalanceValidation = [
  body('openingBalance')
    .exists({ checkNull: true }).withMessage('Opening balance is required')
    .custom(nonNegativeMoneyValidator('Opening balance')),
  validate,
];

const preferencesValidation = [
  body('dashboardPreferences').optional().isObject().withMessage('dashboardPreferences must be an object'),
  body('reminders').optional().isObject().withMessage('reminders must be an object'),
  validate,
];

const changePasswordValidation = [
  body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
  body('newPassword').isString().isLength({ min: 8, max: 128 }).withMessage('New password must be between 8 and 128 characters'),
  body('confirmNewPassword').optional({ values: 'falsy' }).isString(),
  validate,
];

const deleteAccountValidation = [
  body('confirmation').isString().equals('DELETE').withMessage('Please type "DELETE" to confirm permanent account deletion'),
  validate,
];

// 2. Expense Validations
const createExpenseValidation = [
  body('title').isString().withMessage('Title must be a string').trim().notEmpty().withMessage('Expense title is required').isLength({ max: 100 }),
  body('amount').exists({ checkNull: true }).withMessage('Amount is required').custom(positiveMoneyValidator('Amount')),
  body('category').isString().withMessage('Category must be a string').trim().notEmpty().withMessage('Category is required').isLength({ max: 50 }),
  body('paymentMethod').isString().withMessage('Payment method must be a string').trim().notEmpty().withMessage('Payment method is required').isLength({ max: 50 }),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  body('notes').optional({ values: 'null' }).isString().isLength({ max: 500 }).withMessage('Notes cannot exceed 500 characters'),
  body('recurringId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid recurring ID format'),
  validate,
];

const updateExpenseValidation = [
  param('id').isMongoId().withMessage('Invalid expense ID format'),
  body('title').optional().isString().trim().notEmpty().withMessage('Title cannot be empty').isLength({ max: 100 }),
  body('amount').optional().custom(positiveMoneyValidator('Amount')),
  body('category').optional().isString().trim().notEmpty().isLength({ max: 50 }),
  body('paymentMethod').optional().isString().trim().notEmpty().isLength({ max: 50 }),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  body('notes').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  validate,
];

const listTransactionsQueryValidation = [
  ...monthYearQueryValidation,
  query('page').optional({ values: 'falsy' }).isInt({ min: 1, max: 10000 }).withMessage('Invalid page number'),
  query('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 200 }).withMessage('Limit must be between 1 and 200'),
  query('startDate').optional({ values: 'falsy' }).custom(validDateValidator('startDate')),
  query('endDate').optional({ values: 'falsy' }).custom(validDateValidator('endDate')),
  query('search').optional().isString().isLength({ max: 100 }),
  query('sortOrder').optional({ values: 'falsy' }).isIn(['asc', 'desc']).withMessage('sortOrder must be asc or desc'),
  validate,
];

// 3. Income Validations
const createIncomeValidation = [
  body('title').isString().trim().notEmpty().withMessage('Income title is required').isLength({ max: 100 }),
  body('amount').exists({ checkNull: true }).withMessage('Amount is required').custom(positiveMoneyValidator('Amount')),
  body('category').isString().trim().notEmpty().withMessage('Category is required').isLength({ max: 50 }),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  body('notes').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  validate,
];

const updateIncomeValidation = [
  param('id').isMongoId().withMessage('Invalid income ID format'),
  body('title').optional().isString().trim().notEmpty().isLength({ max: 100 }),
  body('amount').optional().custom(positiveMoneyValidator('Amount')),
  body('category').optional().isString().trim().notEmpty().isLength({ max: 50 }),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  body('notes').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  validate,
];

// 4. Savings & Goals Validations
const savingsMutationValidation = [
  body('amount').exists({ checkNull: true }).withMessage('Amount is required').custom(positiveMoneyValidator('Amount')),
  body('goalId').optional({ values: 'falsy' }).isMongoId().withMessage('Invalid goal ID format'),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  body('note').optional({ values: 'null' }).isString().isLength({ max: 200 }),
  validate,
];

const savingsHistoryQueryValidation = [
  ...monthYearQueryValidation,
  query('type').optional({ values: 'falsy' }).isIn(['deposit', 'withdrawal']).withMessage('Type must be deposit or withdrawal'),
  query('goalId').optional({ values: 'falsy' }).custom((val) => {
    if (val === 'general' || isValidObjectId(val)) return true;
    throw new Error('Invalid goalId filter');
  }),
  query('page').optional({ values: 'falsy' }).isInt({ min: 1, max: 10000 }),
  query('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 200 }),
  validate,
];

const createGoalValidation = [
  body('name').isString().trim().notEmpty().withMessage('Goal name is required').isLength({ max: 100 }),
  body('targetAmount').exists({ checkNull: true }).withMessage('Target amount is required').custom(positiveMoneyValidator('Target amount')),
  body('initialAmount').optional({ values: 'falsy' }).custom(nonNegativeMoneyValidator('Initial amount')),
  body('targetDate').optional({ values: 'falsy' }).custom(validDateValidator('Target date')),
  body('description').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  body('category').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('icon').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  validate,
];

const updateGoalValidation = [
  param('id').isMongoId().withMessage('Invalid goal ID format'),
  body('name').optional().isString().trim().notEmpty().isLength({ max: 100 }),
  body('targetAmount').optional().custom(positiveMoneyValidator('Target amount')),
  body('targetDate').optional({ values: 'falsy' }).custom(validDateValidator('Target date')),
  body('description').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  body('category').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('icon').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('status').optional({ values: 'falsy' }).isIn(['active', 'completed']),
  validate,
];

const goalTransferValidation = [
  param('id').isMongoId().withMessage('Invalid goal ID format'),
  body('amount').exists({ checkNull: true }).withMessage('Amount is required').custom(positiveMoneyValidator('Amount')),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  body('note').optional({ values: 'null' }).isString().isLength({ max: 200 }),
  validate,
];

// 5. Budget, Analytics, Calendar
const setBudgetValidation = [
  body('month').optional().isInt({ min: 1, max: 12 }).withMessage('Invalid month (must be between 1 and 12)'),
  body('year').optional().isInt({ min: 1900, max: 2100 }).withMessage('Invalid year (must be between 1900 and 2100)'),
  body('amount').exists({ checkNull: true }).withMessage('Amount is required').custom(nonNegativeMoneyValidator('Budget amount')),
  validate,
];

const monthYearValidation = [...monthYearQueryValidation, validate];

const detailedAnalyticsValidation = [
  ...monthYearQueryValidation,
  query('months').optional({ values: 'falsy' }).isInt({ min: 1, max: 24 }).withMessage('months must be between 1 and 24'),
  validate,
];

// 6. Categories
const createCategoryValidation = [
  body('name').isString().trim().notEmpty().withMessage('Category name is required').isLength({ max: 50 }),
  body('type').optional({ values: 'falsy' }).isIn(['expense', 'income']).withMessage('Category type must be expense or income'),
  body('icon').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('color').optional({ values: 'falsy' }).isString().trim().isLength({ max: 30 }),
  validate,
];

const updateCategoryValidation = [
  param('id').isMongoId().withMessage('Invalid category ID format'),
  body('name').optional().isString().trim().notEmpty().isLength({ max: 50 }),
  body('icon').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('color').optional({ values: 'falsy' }).isString().trim().isLength({ max: 30 }),
  validate,
];

// 7. Recurring
const createRecurringValidation = [
  body('title').isString().trim().notEmpty().withMessage('Schedule title is required').isLength({ max: 100 }),
  body('amount').exists({ checkNull: true }).withMessage('Amount is required').custom(positiveMoneyValidator('Amount')),
  body('category').isString().trim().notEmpty().withMessage('Category is required').isLength({ max: 50 }),
  body('frequency').optional({ values: 'falsy' }).isIn(['daily', 'weekly', 'monthly', 'yearly']).withMessage('Invalid frequency'),
  body('startDate').optional({ values: 'falsy' }).custom(validDateValidator('Start date')),
  body('paymentMethod').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('notes').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  body('isAutoPaid').optional().isBoolean(),
  validate,
];

const updateRecurringValidation = [
  param('id').isMongoId().withMessage('Invalid recurring schedule ID'),
  body('title').optional().isString().trim().notEmpty().isLength({ max: 100 }),
  body('amount').optional().custom(positiveMoneyValidator('Amount')),
  body('category').optional().isString().trim().notEmpty().isLength({ max: 50 }),
  body('frequency').optional({ values: 'falsy' }).isIn(['daily', 'weekly', 'monthly', 'yearly']),
  body('nextDueDate').optional({ values: 'falsy' }).custom(validDateValidator('Next due date')),
  body('paymentMethod').optional({ values: 'falsy' }).isString().trim().isLength({ max: 50 }),
  body('notes').optional({ values: 'null' }).isString().isLength({ max: 500 }),
  body('status').optional({ values: 'falsy' }).isIn(['active', 'paused']),
  body('isAutoPaid').optional().isBoolean(),
  validate,
];

const recordRecurringValidation = [
  param('id').isMongoId().withMessage('Invalid recurring schedule ID'),
  body('date').optional({ values: 'falsy' }).custom(validDateValidator('Date')),
  validate,
];

// 8. Search & Export
const searchQueryValidation = [
  query('q').optional().isString().isLength({ max: 100 }),
  query('type').optional({ values: 'falsy' }).isIn(['all', 'expense', 'income', 'savings']),
  query('startDate').optional({ values: 'falsy' }).custom(validDateValidator('startDate')),
  query('endDate').optional({ values: 'falsy' }).custom(validDateValidator('endDate')),
  query('minAmount').optional({ values: 'falsy' }).isFloat({ min: 0 }),
  query('maxAmount').optional({ values: 'falsy' }).isFloat({ min: 0 }),
  query('page').optional({ values: 'falsy' }).isInt({ min: 1, max: 10000 }),
  query('limit').optional({ values: 'falsy' }).isInt({ min: 1, max: 100 }),
  validate,
];

const exportCsvQueryValidation = [
  query('type').optional({ values: 'falsy' }).isIn(['expenses', 'income', 'savings', 'goals', 'monthly']),
  query('startDate').optional({ values: 'falsy' }).custom(validDateValidator('startDate')),
  query('endDate').optional({ values: 'falsy' }).custom(validDateValidator('endDate')),
  ...monthYearQueryValidation,
  validate,
];

const restoreValidation = [
  body('confirmOverwrite').isBoolean({ strict: true }).custom((val) => {
    if (val !== true) throw new Error('Restore requires explicit confirmation. Set confirmOverwrite to boolean true.');
    return true;
  }),
  body('data').isObject().withMessage('Invalid backup format: missing "data" container object.'),
  validate,
];

module.exports = {
  validate,
  idParamValidation,
  registerValidation,
  loginValidation,
  updateProfileValidation,
  openingBalanceValidation,
  preferencesValidation,
  changePasswordValidation,
  deleteAccountValidation,
  createExpenseValidation,
  updateExpenseValidation,
  listTransactionsQueryValidation,
  createIncomeValidation,
  updateIncomeValidation,
  savingsMutationValidation,
  savingsHistoryQueryValidation,
  createGoalValidation,
  updateGoalValidation,
  goalTransferValidation,
  setBudgetValidation,
  monthYearValidation,
  detailedAnalyticsValidation,
  createCategoryValidation,
  updateCategoryValidation,
  createRecurringValidation,
  updateRecurringValidation,
  recordRecurringValidation,
  searchQueryValidation,
  exportCsvQueryValidation,
  restoreValidation,
};
