import { formatRelativeTime } from '@/lib/utils';
import type { Ticket, User } from '@/types/api';
import { PriorityBadge } from '@/components/shared/PriorityBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';

interface TicketMobileCardProps {
  ticket: Ticket;
  showCreator?: boolean;
}

export function TicketMobileCard({ ticket, showCreator = false }: TicketMobileCardProps) {
  const creator =
    showCreator && typeof ticket.createdBy === 'object' && ticket.createdBy !== null
      ? (ticket.createdBy as User)
      : null;

  return (
    <div className="min-w-0 space-y-3.5 text-left">
      <p className="line-clamp-2 text-[14px] font-medium leading-snug text-foreground">
        {ticket.title}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={ticket.status} />
        <PriorityBadge priority={ticket.priority} />
      </div>

      <div className="flex items-center justify-between gap-3 pt-0.5 text-[12px] text-muted">
        <span className="truncate">
          {showCreator ? `${creator?.name || 'User'} · ${ticket.category}` : ticket.category}
        </span>
        <span className="shrink-0">Updated {formatRelativeTime(ticket.updatedAt)}</span>
      </div>
    </div>
  );
}
