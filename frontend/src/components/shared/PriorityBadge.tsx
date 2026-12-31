import type { TicketPriority } from '@/types/api';
import { cn } from '@/lib/utils';

const PRIORITY_STYLES: Record<TicketPriority, { label: string; pill: string; dot: string }> = {
  low: {
    label: 'Low',
    pill: 'bg-neutral-500/15 text-neutral-800 dark:bg-neutral-400/15 dark:text-neutral-200',
    dot: 'bg-neutral-600 dark:bg-neutral-300',
  },
  medium: {
    label: 'Medium',
    pill: 'bg-blue-500/15 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300',
    dot: 'bg-blue-600 dark:bg-blue-400',
  },
  high: {
    label: 'High',
    pill: 'bg-orange-500/15 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300',
    dot: 'bg-orange-600 dark:bg-orange-400',
  },
  urgent: {
    label: 'Urgent',
    pill: 'bg-red-500/15 text-red-800 dark:bg-red-400/15 dark:text-red-300',
    dot: 'bg-red-600 dark:bg-red-400',
  },
};

export function PriorityBadge({ priority, className }: { priority: TicketPriority; className?: string }) {
  const cfg = PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium leading-4 backdrop-blur-[2px]',
        cfg.pill,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

