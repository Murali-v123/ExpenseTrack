/**
 * Component Tests: ServerHealthBanner (Phase 6.6)
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('../hooks/useServerHealth', () => ({
  useServerHealth: vi.fn(),
}));

import { useServerHealth } from '../hooks/useServerHealth';
import ServerHealthBanner from '../components/common/ServerHealthBanner';

describe('ServerHealthBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when server status is "up" or "checking"', () => {
    useServerHealth.mockReturnValue({ status: 'up', retry: vi.fn() });
    const { container: c1 } = render(<ServerHealthBanner />);
    expect(c1.firstChild).toBeNull();

    useServerHealth.mockReturnValue({ status: 'checking', retry: vi.fn() });
    const { container: c2 } = render(<ServerHealthBanner />);
    expect(c2.firstChild).toBeNull();
  });

  it('shows clean non-technical connecting message when status is "reconnecting"', () => {
    useServerHealth.mockReturnValue({ status: 'reconnecting', retry: vi.fn() });
    render(<ServerHealthBanner />);
    expect(screen.getByText(/connecting to service/i)).toBeInTheDocument();
    expect(screen.queryByText(/render/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  it('shows unavailable message and Retry button when status is "unavailable"', () => {
    const retry = vi.fn();
    useServerHealth.mockReturnValue({ status: 'unavailable', retry });
    render(<ServerHealthBanner />);
    expect(screen.getByText(/service is temporarily unavailable/i)).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: /retry/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(retry).toHaveBeenCalledOnce();
  });

  it('has role=status and aria-live=polite for screen reader support', () => {
    useServerHealth.mockReturnValue({ status: 'unavailable', retry: vi.fn() });
    render(<ServerHealthBanner />);
    const banner = screen.getByRole('status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
  });
});
