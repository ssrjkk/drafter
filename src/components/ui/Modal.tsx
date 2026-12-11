/**
 * Accessible modal dialog with focus trap
 * @module Modal
 * @author ssrjkk
 */

import { useEffect, useRef, useId, useCallback } from 'react';
import { Transition } from './Transitions';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
  ).filter(el => {
    if (el.getAttribute('disabled') !== null) return false;
    if (el.offsetParent === null && !el.hasAttribute('tabindex')) return false;
    return true;
  });
}

export function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md' }: ModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (isOpen) {
      previousFocus.current = document.activeElement as HTMLElement;
      const raf = requestAnimationFrame(() => {
        contentRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isOpen]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }

    if (e.key === 'Tab' && contentRef.current) {
      const focusable = getFocusableElements(contentRef.current);
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;

      const active = document.activeElement;
      const atDialogStart = active === contentRef.current || !contentRef.current.contains(active);
      if (atDialogStart) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleKeyDown]);

  useEffect(() => {
    if (!isOpen) {
      previousFocus.current?.focus();
    }
  }, [isOpen]);

  return (
    <Transition
      show={isOpen}
      enter="transition-all duration-200 ease-out"
      enterFrom="opacity-0"
      enterTo="opacity-100"
      leave="transition-all duration-150 ease-in"
      leaveFrom="opacity-100"
      leaveTo="opacity-0"
    >
      <div
        data-testid="modal-backdrop"
        className="fixed inset-0 workspace-dialog-backdrop flex items-center justify-center z-50 p-4"
        onClick={onClose}
      >
        <div
          ref={contentRef}
          tabIndex={-1}
          className={`workspace-dialog ${maxWidth} w-full animate-scaleIn`}
          onClick={(e: React.MouseEvent) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <h3 id={titleId} className="workspace-dialog-title">
            {title}
          </h3>
          {children}
        </div>
      </div>
    </Transition>
  );
}
