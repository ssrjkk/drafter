/**
 * Shared action button
 * @module RippleButton
 * @author ssrjkk
 */

import type { ReactNode, MouseEvent } from 'react';

interface RippleButtonProps {
  children: ReactNode;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit' | 'reset';
  'aria-expanded'?: boolean;
  'aria-label'?: string;
}

export function RippleButton({
  children,
  onClick,
  variant = "primary",
  disabled = false,
  className = "",
  type = "button",
  "aria-expanded": ariaExpanded,
  "aria-label": ariaLabel,
}: RippleButtonProps) {
  const variants = {
    primary: "workspace-primary-button",
    secondary: "workspace-secondary",
    danger: "bg-red-100 dark:bg-red-500/20 border border-red-300 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-500/30",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-expanded={ariaExpanded}
      aria-label={ariaLabel}
      className={`rounded-sm px-6 py-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--workspace-accent) disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
