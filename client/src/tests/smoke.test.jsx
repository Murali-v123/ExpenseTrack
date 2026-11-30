import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

describe('Client Vitest Test Infrastructure', () => {
  it('renders a simple element and asserts in DOM', () => {
    render(<div data-testid="test-elem">ExpenseTrack</div>);
    expect(screen.getByTestId('test-elem')).toHaveTextContent('ExpenseTrack');
  });
});
