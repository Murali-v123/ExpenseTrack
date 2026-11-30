/**
 * P16 — Component Tests: ServerHealthBanner (P12)
 *
 * Tests that the banner is hidden when the server is 'up',
 * and visible with the correct message when 'waking' or 'down'.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock the hook before importing the component
vi.mock('../hooks/useServerHealth', () => ({
  useServerHealth: vi.fn(),
}));

import { useServerHealth } from '../hooks/useServerHealth';
import ServerHealthBanner from '../components/common/ServerHealthBanner';

describe('ServerHealthBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when server status is "up"', () => {
    useServerHealth.mockReturnValue({ status: 'up', retry: vi.fn() });
    const { container } = render(<ServerHealthBanner />);
    expect(container.firstChild).toBeNull();
  });

  it('shows waking message when status is "waking"', () => {
    useServerHealth.mockReturnValue({ status: 'waking', retry: vi.fn() });
    render(<ServerHealthBanner />);
    expect(screen.getByText(/server is waking up/i)).toBeInTheDocument();
  });

  it('shows unreachable message when status is "down"', () => {
    useServerHealth.mockReturnValue({ status: 'down', retry: vi.fn() });
    render(<ServerHealthBanner />);
    expect(screen.getByText(/server is unreachable/i)).toBeInTheDocument();
  });

  it('shows Retry button only when status is "down"', () => {
    useServerHealth.mockReturnValue({ status: 'down', retry: vi.fn() });
    render(<ServerHealthBanner />);
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('does not show Retry button when status is "waking"', () => {
    useServerHealth.mockReturnValue({ status: 'waking', retry: vi.fn() });
    render(<ServerHealthBanner />);
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  it('has role=status and aria-live=polite for screen reader support', () => {
    useServerHealth.mockReturnValue({ status: 'down', retry: vi.fn() });
    render(<ServerHealthBanner />);
    const banner = screen.getByRole('status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
  });
});
