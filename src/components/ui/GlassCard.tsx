/**
 * Bordered workspace surface
 * @module GlassCard
 * @author ssrjkk
 */

import type { ReactNode } from 'react';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  glow?: boolean;
}

export function GlassCard({ children, className = "", hover = false, glow = false }: GlassCardProps) {
  return (
    <div
      className={`rounded-xl border border-(--workspace-border) bg-(--workspace-surface) ${
        hover ? 'transition-colors hover:border-gray-400 dark:hover:border-gray-500' : ''
      } ${glow ? 'shadow-glow' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
