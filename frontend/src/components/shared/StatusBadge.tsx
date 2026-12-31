import type { TicketStatus } from '@/types/api';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<TicketStatus, { label: string; pill: string; dot: string }> = {
  open: {
    label: 'Open',
    pill: 'bg-blue-500/15 text-blue-800 dark:bg-blue-400/15 dark:text-blue-300',
    dot: 'bg-blue-600 dark:bg-blue-400',
  },
  'in-progress': {
    label: 'In Progress',
    pill: 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
    dot: 'bg-amber-600 dark:bg-amber-400',
  },
  resolved: {
    label: 'Resolved',
    pill: 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
  },
  closed: {
    label: 'Closed',
    pill: 'bg-neutral-500/15 text-neutral-800 dark:bg-neutral-400/15 dark:text-neutral-200',
    dot: 'bg-neutral-600 dark:bg-neutral-300',
  },
};

export function StatusBadge({ status, className }: { status: TicketStatus; className?: string }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.open;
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

