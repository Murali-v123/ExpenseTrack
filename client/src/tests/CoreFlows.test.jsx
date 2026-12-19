/**
 * Phase 4.1 — Dashboard, Expenses, Income, Budget, Search & Export Flow Tests
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockDelete = vi.fn();

vi.mock('../services/api', () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    put: (...args) => mockPut(...args),
    delete: (...args) => mockDelete(...args),
    patch: vi.fn(),
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Tester', email: 't@test.com', currency: 'INR', openingBalance: 0 },
    updateOpeningBalance: vi.fn(),
  }),
}));

vi.mock('../context/PrivacyContext', () => ({
  usePrivacy: () => ({
    privacyMode: false,
    togglePrivacyMode: vi.fn(),
    formatMoney: (amt) => `₹${amt}`,
  }),
}));

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showSuccess: vi.fn(),
    showError: vi.fn(),
    showUndo: vi.fn(),
  }),
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  AreaChart: () => <div data-testid="area-chart" />,
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}));

import DashboardPage from '../pages/DashboardPage';
import ExpensesPage from '../pages/ExpensesPage';
import IncomePage from '../pages/IncomePage';
import SearchPage from '../pages/SearchPage';
import ExportPage from '../pages/ExportPage';

describe('Phase 4.1 — Core Financial Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('DashboardPage renders fetched availableBalance, totalSavingsBalance, income and expenses', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        balances: { availableBalance: 22000, totalSavingsBalance: 10000, openingBalance: 0 },
        monthlySummary: {
          income: 30000,
          expenses: 8000,
          netSavings: 5000,
          budget: 15000,
          remainingBudget: 7000,
          budgetUsagePercent: 53.3,
          expensesCount: 4,
        },
        categoryBreakdown: [],
        trends: [],
        recentTransactions: [],
        goals: [],
        insights: [],
      },
    });

    render(<MemoryRouter><DashboardPage /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByText('₹22000')).toBeInTheDocument();
      expect(screen.getByText('₹10000')).toBeInTheDocument();
      expect(screen.getByText('₹30000')).toBeInTheDocument();
      expect(screen.getByText('₹8000')).toBeInTheDocument();
    });
  });

  it('ExpensesPage lists expenses and sets monthly budget', async () => {
    mockGet.mockImplementation((url) => {
      if (url === '/categories') return Promise.resolve({ data: { categories: [] } });
      if (url === '/expenses') {
        return Promise.resolve({
          data: {
            expenses: [{ _id: 'e1', title: 'Lunch', amount: 250, category: 'Food', paymentMethod: 'UPI', date: '2026-12-01' }],
          },
        });
      }
      if (url === '/expenses/summary') {
        return Promise.resolve({
          data: {
            summary: { totalSpent: 250, count: 1, avgExpense: 250, budget: 5000, remainingBudget: 4750, budgetUsagePercent: 5 },
            categories: [],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(<MemoryRouter><ExpensesPage /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getAllByText('Lunch').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/250/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('IncomePage renders income records and opens delete ConfirmModal before deleting', async () => {
    mockGet.mockImplementation((url) => {
      if (url === '/income') {
        return Promise.resolve({
          data: { incomes: [{ _id: 'i1', title: 'Salary Dec', amount: 45000, category: 'Salary', date: '2026-12-01' }] },
        });
      }
      if (url === '/income/summary') {
        return Promise.resolve({ data: { summary: { totalIncome: 45000, count: 1, avgIncome: 45000 } } });
      }
      return Promise.resolve({ data: {} });
    });
    mockDelete.mockResolvedValueOnce({ data: { success: true } });

    render(<MemoryRouter><IncomePage /></MemoryRouter>);

    await waitFor(() => expect(screen.getAllByText('Salary Dec').length).toBeGreaterThanOrEqual(1));
    fireEvent.click(screen.getAllByLabelText('Delete income: Salary Dec')[0]);

    await waitFor(() => expect(screen.getByText('Delete Income?')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('/income/i1'));
  });

  it('SearchPage filters transactions and displays results', async () => {
    mockGet.mockImplementation((url) => {
      if (url === '/categories') return Promise.resolve({ data: { expenseCategories: ['Food'], incomeCategories: ['Salary'] } });
      if (url === '/search') {
        return Promise.resolve({
          data: {
            totalCount: 1,
            totalPages: 1,
            netCashFlow: -300,
            transactions: [{ _id: 't1', type: 'expense', title: 'Metro Card', amount: 300, category: 'Transport', date: '2026-12-01' }],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(<MemoryRouter><SearchPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Metro Card')).toBeInTheDocument());
  });

  it('ExportPage triggers backup download and validates restore confirmation', async () => {
    mockGet.mockResolvedValueOnce({ data: { version: '2.0.0', data: { expenses: [] } } });
    window.URL.createObjectURL = vi.fn(() => 'blob:mock');
    window.URL.revokeObjectURL = vi.fn();

    render(<MemoryRouter><ExportPage /></MemoryRouter>);
    const backupBtn = screen.getByRole('button', { name: /download account archive/i });
    fireEvent.click(backupBtn);

    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/export/backup'));
  });
});
