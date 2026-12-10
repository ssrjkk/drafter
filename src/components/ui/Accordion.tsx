/**
 * Collapsible accordion component
 * @module Accordion
 * @author ssrjkk
 */

import { useState, useId } from 'react';
import type { ReactNode } from 'react';
import { Collapse } from './Transitions';

interface AccordionProps {
  icon?: string;
  title: string;
  subtitle?: string;
  badge?: string | number;
  children: ReactNode;
  defaultOpen?: boolean;
}

export function Accordion({
  icon,
  title,
  subtitle,
  badge,
  children,
  defaultOpen = false,
}: AccordionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <div className="space-y-3">
        <button
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-controls={contentId}
          className="workspace-rail-row"
        >
          <div className="flex items-center gap-3">
            {icon && <span className="text-sm text-(--workspace-muted)" aria-hidden="true">{icon}</span>}
            <div className="text-left">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{title}</p>
              {subtitle && (
                <p className="text-xs text-(--workspace-muted)">{subtitle}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {badge !== undefined && (
              <span className="text-xs text-gray-500 dark:text-gray-400">{badge}</span>
            )}
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
              <path d="m5 8 5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </button>

      <Collapse show={isOpen}>
        <div id={contentId} role="region">
          {children}
        </div>
      </Collapse>
    </div>
  );
}
