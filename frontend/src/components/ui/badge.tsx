import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'accent';
}

export function Badge({ className, tone = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium leading-4 backdrop-blur-[2px]',
        tone === 'accent'
          ? 'bg-indigo-500/15 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300'
          : 'bg-neutral-500/15 text-neutral-700 dark:bg-neutral-400/15 dark:text-neutral-200',
        className
      )}
      {...props}
    />
  );
}

