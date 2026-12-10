/**
 * Auto-resizing textarea component
 * @module AutoResizeTextarea
 * @author ssrjkk
 */

import { useRef, useEffect, useId, type RefObject } from 'react';

interface AutoResizeTextareaProps {
  value: string;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLTextAreaElement>;
  placeholder?: string;
  className?: string;
  maxLength?: number;
  variant?: 'default' | 'document';
  'aria-label'?: string;
}

export function AutoResizeTextarea({ 
  value,
  inputRef,
  onChange,
  onKeyDown,
  placeholder, 
  className = "", 
  maxLength,
  variant = 'default',
  'aria-label': ariaLabel
}: AutoResizeTextareaProps) {
  const localRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = inputRef ?? localRef;
  const generatedId = useId();
  const textareaId = ariaLabel ? undefined : generatedId;
  
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [value, textareaRef]);

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        id={textareaId}
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-label={ariaLabel}
        aria-describedby={maxLength && variant === 'default' ? `${generatedId}-count` : undefined}
        className={`w-full border px-4 py-3 text-sm resize-none ${
          variant === 'document'
            ? 'workspace-writing-input rounded-sm border-(--workspace-border) bg-(--workspace-surface) text-(--workspace-ink) placeholder:text-(--workspace-muted)'
            : 'rounded-xl border-gray-200 bg-gray-50 text-gray-800 placeholder-gray-400 focus:bg-gray-100 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:placeholder-gray-500 dark:focus:bg-white/10'
        } ${className}`}
        rows={3}
      />
      {maxLength && variant === 'default' && (
        <div id={`${generatedId}-count`} className="absolute bottom-2 right-2 text-xs text-gray-500" aria-live="polite">
          {value.length}/{maxLength}
        </div>
      )}
    </div>
  );
}
