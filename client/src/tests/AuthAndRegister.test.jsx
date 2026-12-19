/**
 * Phase 4.1 — AuthContext & RegisterPage Tests (Registration, Login, Logout, Session Expiry)
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockPost = vi.fn();
const mockGet = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../services/api', () => ({
  default: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => mockNavigate };
});

import { AuthProvider, useAuth } from '../context/AuthContext';
import RegisterPage from '../pages/RegisterPage';

function AuthHarness() {
  const { user, loading, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
      <span data-testid="email">{user?.email || 'none'}</span>
      <button onClick={() => login('a@b.com', 'Password123')}>do-login</button>
      <button onClick={() => logout()}>do-logout</button>
    </div>
  );
}

describe('Phase 4.1 — AuthContext & RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('hydrates from /auth/me, supports login/logout, and clears state on session expiry', async () => {
    mockGet.mockResolvedValueOnce({ data: { user: { id: '1', email: 'me@test.com', name: 'Me' } } });
    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('email')).toHaveTextContent('me@test.com');
      expect(screen.getByTestId('authed')).toHaveTextContent('true');
    });

    // Simulate session expiry event from api.js 401 interceptor
    act(() => {
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('authed')).toHaveTextContent('false');
      expect(screen.getByTestId('email')).toHaveTextContent('none');
    });

    // Login & Logout
    mockPost.mockResolvedValueOnce({ data: { user: { id: '1', email: 'a@b.com' } } });
    fireEvent.click(screen.getByText('do-login'));
    await waitFor(() => expect(screen.getByTestId('email')).toHaveTextContent('a@b.com'));

    mockPost.mockResolvedValueOnce({ data: { success: true } });
    fireEvent.click(screen.getByText('do-logout'));
    await waitFor(() => expect(screen.getByTestId('authed')).toHaveTextContent('false'));
  });

  it('validates and submits registration form cleanly', async () => {
    mockGet.mockRejectedValueOnce(new Error('401'));
    mockPost.mockResolvedValueOnce({ data: { user: { id: '2', email: 'new@test.com' } } });

    render(
      <MemoryRouter>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('e.g. Alex Miller'), { target: { value: 'Alex Miller' } });
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), { target: { value: 'new@test.com' } });
    const pwFields = screen.getAllByPlaceholderText('••••••••');
    fireEvent.change(pwFields[0], { target: { value: 'Password123' } });
    fireEvent.change(pwFields[1], { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/auth/register',
        expect.objectContaining({ name: 'Alex Miller', email: 'new@test.com', password: 'Password123' })
      );
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });
});
