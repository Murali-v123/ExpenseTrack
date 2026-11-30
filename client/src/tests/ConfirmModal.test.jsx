/**
 * P16 — Component Tests: ConfirmModal
 *
 * Tests that the confirmation dialog renders correctly, fires callbacks,
 * and meets WCAG accessibility requirements (role, aria-modal, focus).
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ConfirmModal from '../components/common/ConfirmModal';

function renderModal(overrides = {}) {
  const defaults = {
    isOpen: true,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    title: 'Delete Entry',
    message: 'This action cannot be undone.',
    confirmText: 'Delete',
    isDanger: true,
  };
  return render(<ConfirmModal {...defaults} {...overrides} />);
}

describe('ConfirmModal', () => {
  it('renders nothing when isOpen is false', () => {
    const { container } = renderModal({ isOpen: false });
    expect(container.firstChild).toBeNull();
  });

  it('renders title and message when open', () => {
    renderModal();
    expect(screen.getByText('Delete Entry')).toBeInTheDocument();
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument();
  });

  it('renders confirm and cancel buttons', () => {
    renderModal();
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('calls onConfirm when confirm button is clicked', () => {
    const onConfirm = vi.fn();
    renderModal({ onConfirm });
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('calls onClose when cancel button is clicked', () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('calls onClose when backdrop is clicked', () => {
    const onClose = vi.fn();
    renderModal({ onClose });
    // The fixed backdrop is aria-hidden, click it
    const backdrop = document.querySelector('[aria-hidden="true"]');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('meets WCAG: has role=alertdialog and aria-modal=true', () => {
    renderModal();
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('meets WCAG: dialog is labelled by title element', () => {
    renderModal();
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveAttribute('aria-labelledby', 'confirm-modal-title');
    expect(document.getElementById('confirm-modal-title')).toHaveTextContent('Delete Entry');
  });

  it('disables buttons and shows "Processing…" when isLoading=true', () => {
    renderModal({ isLoading: true, confirmText: 'Delete' });
    expect(screen.getByText('Processing...')).toBeInTheDocument();
    screen.getAllByRole('button').forEach((btn) => {
      expect(btn).toBeDisabled();
    });
  });
});
