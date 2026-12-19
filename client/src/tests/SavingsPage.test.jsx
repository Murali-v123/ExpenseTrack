/**
 * Phase 4.1 — SavingsPage Tests (Deposits, Withdrawals, Goals)
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../services/api', () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    put: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', currency: 'INR' } }),
}));

vi.mock('../context/PrivacyContext', () => ({
  usePrivacy: () => ({ formatMoney: (v) => `₹${v}` }),
}));

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

import SavingsPage from '../pages/SavingsPage';

describe('Phase 4.1 — SavingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockImplementation((url) => {
      if (url === '/savings/balance') {
        return Promise.resolve({
          data: {
            balance: 15000,
            totalDeposits: 20000,
            totalWithdrawals: 5000,
            totalGoalAllocated: 5000,
            generalSavings: 10000,
          },
        });
      }
      if (url === '/savings/goals') {
        return Promise.resolve({
          data: {
            goals: [
              { _id: 'g1', name: 'Emergency Fund', targetAmount: 20000, currentAmount: 5000, status: 'active', category: 'Emergency Fund', icon: 'shield' },
            ],
          },
        });
      }
      if (url === '/savings/history') {
        return Promise.resolve({ data: { transactions: [] } });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it('displays total savings, general unallocated savings, and goal cards', async () => {
    render(<MemoryRouter><SavingsPage /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByText('₹15000')).toBeInTheDocument();
      expect(screen.getByText('₹10000')).toBeInTheDocument();
      expect(screen.getAllByText('Emergency Fund').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('submits a savings deposit through /savings/deposit', async () => {
    mockPost.mockResolvedValueOnce({ data: { success: true } });
    render(<MemoryRouter><SavingsPage /></MemoryRouter>);

    await waitFor(() => expect(screen.getAllByText('Emergency Fund').length).toBeGreaterThanOrEqual(1));
    fireEvent.click(screen.getAllByRole('button', { name: /add savings|deposit/i })[0]);

    const amountInput = await screen.findByPlaceholderText('0.00');
    fireEvent.change(amountInput, { target: { value: '2500' } });
    fireEvent.submit(amountInput.closest('form'));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/savings/deposit',
        expect.objectContaining({ amount: '2500' })
      );
    });
  });
});
