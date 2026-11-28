/**
 * Realistic Development Seed Data Generator (Addendum 9 & Phase 6)
 *
 * Creates a complete test user with ~3 months of realistic financial activity:
 * - Income (Salary, Freelance)
 * - Expenses across all categories & payment methods
 * - Monthly Budgets
 * - Savings Goals ('Emergency Fund', 'Laptop Upgrade', 'Vacation')
 * - Savings Deposits & Withdrawals
 * - Recurring schedules ('Broadband', 'Gym', 'Cloud Storage')
 *
 * SAFETY GUARD (Addendum 7):
 * Refuses to run if MONGODB_URI contains "mongodb.net" unless "--i-know-this-is-production" is passed.
 * Never runs in production by default.
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Explicit env loading (Addendum 7)
dotenv.config({ path: path.resolve(__dirname, '../.env.example') });

const User = require('../models/User');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');

async function seedDevData() {
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expensetrack';

  // Production Atlas Safety Guard (Addendum 7)
  if (mongoURI.includes('mongodb.net')) {
    const hasOverride = process.argv.includes('--i-know-this-is-production');
    if (!hasOverride) {
      console.error('================================================================');
      console.error(' [BLOCKED] Refusing to seed database on MongoDB Atlas (mongodb.net)!');
      console.error(' seed-dev.js is strictly for local development and testing.');
      console.error(' If you really want to run this, pass: --i-know-this-is-production');
      console.error('================================================================');
      process.exit(1);
    }
  }

  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--i-know-this-is-production')) {
    console.error('[BLOCKED] seed-dev.js cannot run in NODE_ENV=production');
    process.exit(1);
  }

  console.log('Connecting to local database for seeding...');
  await mongoose.connect(mongoURI);

  const testEmail = 'demo.user@expensetrack.local';
  console.log(`Checking existing test user: ${testEmail}...`);

  // Remove previous demo user if exists to keep clean idempotent state
  const existingUser = await User.findOne({ email: testEmail });
  if (existingUser) {
    const userId = existingUser._id;
    await Promise.all([
      Expense.deleteMany({ userId }),
      Income.deleteMany({ userId }),
      Savings.deleteMany({ userId }),
      SavingsGoal.deleteMany({ userId }),
      Budget.deleteMany({ userId }),
      Recurring.deleteMany({ userId }),
      Category.deleteMany({ userId }),
      User.deleteOne({ _id: userId }),
    ]);
    console.log('Cleaned up previous demo user records.');
  }

  // Create demo user (plain password will be hashed by User pre-save hook)
  const user = await User.create({
    name: 'Alex Rivera',
    email: testEmail,
    passwordHash: 'DemoPassword123!',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    openingBalance: 25000,
    tokenVersion: 0,
    dashboardPreferences: {
      visibleCards: ['availableBalance', 'monthlyIncome', 'monthlyExpenses', 'totalSavings'],
      visibleSections: {
        insights: true,
        trends: true,
        categories: true,
        goals: true,
        recent: true,
      },
      privacyMode: false,
    },
    reminders: {
      dailyExpense: { enabled: true, time: '21:00' },
      weeklyReview: { enabled: true, dayOfWeek: 0, time: '18:00' },
      monthlyBudget: { enabled: true, dayOfMonth: 1, time: '09:00' },
      recurringPayments: { enabled: true },
    },
  });

  const userId = user._id;
  console.log(`Created demo user: ${user.name} (${userId})`);

  // Custom Categories
  const customCategories = await Category.insertMany([
    { userId, name: 'Fitness', nameLower: 'fitness', type: 'expense', icon: 'dumbbell', color: '#10b981' },
    { userId, name: 'Investments', nameLower: 'investments', type: 'expense', icon: 'trending-up', color: '#3b82f6' },
    { userId, name: 'Consulting', nameLower: 'consulting', type: 'income', icon: 'briefcase', color: '#8b5cf6' },
  ]);

  // Savings Goals
  const goalEmergency = await SavingsGoal.create({
    userId,
    name: 'Emergency Fund',
    targetAmount: 150000,
    currentAmount: 60000,
    targetDate: new Date('2027-06-30'),
    description: '6 months of living expenses reserve',
    category: 'Emergency Fund',
    icon: 'shield-check',
    status: 'active',
  });

  const goalLaptop = await SavingsGoal.create({
    userId,
    name: 'MacBook Pro M4',
    targetAmount: 120000,
    currentAmount: 45000,
    targetDate: new Date('2027-03-31'),
    description: 'Work workstation upgrade',
    category: 'Gadgets & Tech',
    icon: 'laptop',
    status: 'active',
  });

  const goalVacation = await SavingsGoal.create({
    userId,
    name: 'Japan Autumn Tour',
    targetAmount: 80000,
    currentAmount: 20000,
    targetDate: new Date('2027-10-15'),
    description: 'Kyoto and Tokyo autumn trip',
    category: 'Travel & Vacation',
    icon: 'plane',
    status: 'active',
  });

  // Generate ~3 months of data (months -2, -1, 0)
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  const expensesToInsert = [];
  const incomesToInsert = [];
  const savingsToInsert = [];
  const budgetsToInsert = [];

  for (let offset = 2; offset >= 0; offset--) {
    let m = currentMonth - offset;
    let y = currentYear;
    if (m < 0) {
      m += 12;
      y -= 1;
    }

    // Monthly Budget
    budgetsToInsert.push({
      userId,
      month: m + 1,
      year: y,
      amount: 45000,
    });

    // Incomes for month
    incomesToInsert.push(
      {
        userId,
        title: 'Monthly Tech Salary',
        amount: 85000,
        category: 'Salary',
        date: new Date(y, m, 1, 10, 0),
        notes: 'Monthly direct bank deposit',
        isDeleted: false,
      },
      {
        userId,
        title: 'UI Design Consulting',
        amount: 18500,
        category: 'Freelance',
        date: new Date(y, m, 14, 15, 30),
        notes: 'Client invoice milestone payment',
        isDeleted: false,
      }
    );

    // Expenses for month
    expensesToInsert.push(
      {
        userId,
        title: 'Apartment Maintenance & Rent',
        amount: 18000,
        category: 'Bills',
        paymentMethod: 'Bank Transfer',
        date: new Date(y, m, 3, 11, 0),
        notes: 'Monthly rent transfer',
        isDeleted: false,
      },
      {
        userId,
        title: 'Supermarket Groceries',
        amount: 4250,
        category: 'Groceries',
        paymentMethod: 'Credit Card',
        date: new Date(y, m, 5, 18, 20),
        notes: 'Monthly staples',
        isDeleted: false,
      },
      {
        userId,
        title: 'Dinner at Olive Bistro',
        amount: 2400,
        category: 'Food',
        paymentMethod: 'UPI',
        date: new Date(y, m, 10, 20, 30),
        notes: 'Team dinner celebration',
        isDeleted: false,
      },
      {
        userId,
        title: 'Fuel & Metro Card Reload',
        amount: 1800,
        category: 'Transport',
        paymentMethod: 'UPI',
        date: new Date(y, m, 12, 9, 15),
        notes: 'Commute expenses',
        isDeleted: false,
      },
      {
        userId,
        title: 'Fiber Internet & Utilities',
        amount: 1499,
        category: 'Bills',
        paymentMethod: 'UPI',
        date: new Date(y, m, 16, 14, 0),
        notes: 'Home broadband',
        isDeleted: false,
      },
      {
        userId,
        title: 'Streaming & Software Subscriptions',
        amount: 1290,
        category: 'Subscriptions',
        paymentMethod: 'Credit Card',
        date: new Date(y, m, 20, 10, 0),
        notes: 'Spotify, Netflix & GitHub Pro',
        isDeleted: false,
      },
      {
        userId,
        title: 'Weekend Groceries & Snacks',
        amount: 2150,
        category: 'Groceries',
        paymentMethod: 'UPI',
        date: new Date(y, m, 24, 17, 45),
        notes: 'Weekly fresh items',
        isDeleted: false,
      }
    );

    // Savings for month
    savingsToInsert.push(
      {
        userId,
        amount: 20000,
        date: new Date(y, m, 2, 12, 0),
        type: 'deposit',
        note: 'Emergency Fund contribution',
        goalId: goalEmergency._id,
      },
      {
        userId,
        amount: 15000,
        date: new Date(y, m, 4, 12, 0),
        type: 'deposit',
        note: 'Laptop savings allocation',
        goalId: goalLaptop._id,
      },
      {
        userId,
        amount: 6667,
        date: new Date(y, m, 6, 12, 0),
        type: 'deposit',
        note: 'Japan trip fund contribution',
        goalId: goalVacation._id,
      },
      {
        userId,
        amount: 5000,
        date: new Date(y, m, 15, 12, 0),
        type: 'deposit',
        note: 'General unallocated savings reserve',
        goalId: null,
      }
    );
  }

  // Insert seed records
  await Promise.all([
    Budget.insertMany(budgetsToInsert),
    Income.insertMany(incomesToInsert),
    Expense.insertMany(expensesToInsert),
    Savings.insertMany(savingsToInsert),
  ]);

  // Recurring schedules
  await Recurring.insertMany([
    {
      userId,
      title: 'Airtel Fiber Broadband',
      amount: 1499,
      category: 'Bills',
      paymentMethod: 'UPI',
      frequency: 'monthly',
      startDate: new Date('2026-01-15'),
      anchorDay: 15,
      nextDueDate: new Date('2026-12-15'),
      status: 'active',
      isAutoPaid: true,
      notes: 'High-speed gigabit internet plan',
    },
    {
      userId,
      title: 'Cult.Fit Gym Membership',
      amount: 2500,
      category: 'Subscriptions',
      paymentMethod: 'Credit Card',
      frequency: 'monthly',
      startDate: new Date('2026-01-01'),
      anchorDay: 1,
      nextDueDate: new Date('2026-12-01'),
      status: 'active',
      isAutoPaid: false,
      notes: 'Monthly fitness pass',
    },
    {
      userId,
      title: 'Google One Cloud Storage',
      amount: 210,
      category: 'Subscriptions',
      paymentMethod: 'Credit Card',
      frequency: 'monthly',
      startDate: new Date('2026-01-20'),
      anchorDay: 20,
      nextDueDate: new Date('2026-12-20'),
      status: 'active',
      isAutoPaid: true,
      notes: '2TB Google Drive storage',
    },
  ]);

  console.log('================================================================');
  console.log(' [SUCCESS] Realistic development seed data generated:');
  console.log(` - Demo Account: ${testEmail}`);
  console.log(' - Password:     DemoPassword123!');
  console.log(` - Expenses:     ${expensesToInsert.length} records`);
  console.log(` - Incomes:      ${incomesToInsert.length} records`);
  console.log(` - Savings:      ${savingsToInsert.length} records`);
  console.log(` - Budgets:      ${budgetsToInsert.length} monthly budgets`);
  console.log(` - Goals:        3 active savings goals with ~₹1.25L accumulated`);
  console.log(' - Recurring:    3 active recurring payment rules');
  console.log('================================================================');

  await mongoose.disconnect();
}

if (require.main === module) {
  seedDevData().catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  });
}

module.exports = { seedDevData };
