/**
 * P16 — Component Tests: StatCard
 *
 * StatCard is used by DashboardPage to display summary metrics.
 * Tests that it renders title, value, subtitle, trend, and icon.
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TrendingUp } from 'lucide-react';
import StatCard from '../components/common/StatCard';

describe('StatCard', () => {
  it('renders title and value', () => {
    render(<StatCard title="Total Income" value="₹45,000" />);
    expect(screen.getByText('Total Income')).toBeInTheDocument();
    expect(screen.getByText('₹45,000')).toBeInTheDocument();
  });

  it('renders subtitle when provided', () => {
    render(<StatCard title="Expenses" value="₹12,000" subtitle="This month" />);
    expect(screen.getByText('This month')).toBeInTheDocument();
  });

  it('renders trend indicator with positive style', () => {
    render(
      <StatCard title="Savings" value="₹8,000" trend="+12%" trendType="positive" />
    );
    const trend = screen.getByText('+12%');
    expect(trend).toBeInTheDocument();
    expect(trend.className).toMatch(/text-\[var\(--color-success\)\]|green/);
  });

  it('renders trend indicator with negative style', () => {
    render(
      <StatCard title="Overspend" value="-₹500" trend="-5%" trendType="negative" />
    );
    const trend = screen.getByText('-5%');
    expect(trend).toBeInTheDocument();
  });

  it('renders an icon when provided', () => {
    const { container } = render(
      <StatCard title="Income" value="₹50,000" icon={TrendingUp} />
    );
    // Lucide renders an SVG element
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('applies variant classes', () => {
    const { container } = render(
      <StatCard title="Income" value="₹50,000" variant="emerald" />
    );
    // emerald variant has semantic surface token class
    expect(container.firstChild.className).toMatch(/bg-\[var\(--color-success-surface\)\]/);
  });
});
