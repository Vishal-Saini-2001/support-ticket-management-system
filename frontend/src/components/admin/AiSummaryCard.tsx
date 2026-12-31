'use client';

import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAiDashboardSummary } from '@/hooks/useAi';
import { useAuth } from '@/hooks/useAuth';
import { extractApiError } from '@/lib/errors';
import type { AiSummarySectionKey } from '@/types/api';
import { Skeleton } from '@/components/ui/skeleton';
import { CALM_EASE } from '@/components/ui/motion';
import { cn } from '@/lib/utils';

const SECTION_ORDER: AiSummarySectionKey[] = [
  'needs_attention',
  'recent_activity',
  'resolution_overview',
  'overall_workload',
];

const SECTION_META: Record<
  AiSummarySectionKey,
  {
    title: string;
    emptyMessage: string;
    icon: LucideIcon;
    iconClassName: string;
    bulletClassName: string;
    emptyIcon: LucideIcon;
    emptyBadgeClassName: string;
  }
> = {
  needs_attention: {
    title: 'Needs Attention',
    emptyMessage: 'All caught up — no tickets currently require immediate attention.',
    icon: AlertTriangle,
    iconClassName: 'text-amber-600 dark:text-amber-400',
    bulletClassName: 'bg-amber-500',
    emptyIcon: CheckCircle2,
    emptyBadgeClassName:
      'bg-emerald-500/15 text-emerald-600 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-400',
  },
  recent_activity: {
    title: 'Recent Activity',
    emptyMessage: 'No recent ticket activity or updates to highlight right now.',
    icon: Activity,
    iconClassName: 'text-blue-600 dark:text-blue-400',
    bulletClassName: 'bg-blue-500',
    emptyIcon: Activity,
    emptyBadgeClassName:
      'bg-blue-500/15 text-blue-600 ring-1 ring-inset ring-blue-500/25 dark:text-blue-400',
  },
  resolution_overview: {
    title: 'Resolution Overview',
    emptyMessage: 'No recent ticket resolutions or progress updates recorded yet.',
    icon: CheckCircle2,
    iconClassName: 'text-emerald-600 dark:text-emerald-400',
    bulletClassName: 'bg-emerald-500',
    emptyIcon: CheckCircle2,
    emptyBadgeClassName:
      'bg-emerald-500/15 text-emerald-600 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-400',
  },
  overall_workload: {
    title: 'Overall Workload',
    emptyMessage: 'No workload observations are available right now.',
    icon: BarChart3,
    iconClassName: 'text-accent',
    bulletClassName: 'bg-accent',
    emptyIcon: BarChart3,
    emptyBadgeClassName: 'bg-accent/15 text-accent ring-1 ring-inset ring-accent/25',
  },
};

function formatSummaryTimestamp(isoString: string | null): string | null {
  if (!isoString) {
    return null;
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function AiSummaryCard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [isExpanded, setIsExpanded] = useState(true);
  const summaryQuery = useAiDashboardSummary(isAdmin);

  if (!isAdmin) {
    return null;
  }

  const data = summaryQuery.data;
  const hasSummary = Boolean(data?.summary);
  const formattedTimestamp = formatSummaryTimestamp(data?.generatedAt ?? null);
  const isRefreshing =
    (summaryQuery.isFetching && hasSummary) || Boolean(data?.isUpdating);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: CALM_EASE }}
      aria-labelledby="ai-summary-heading"
      className="overflow-hidden rounded-md border border-border bg-background transition-colors duration-150"
    >
      {/* Accordion Header */}
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls="ai-summary-content"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="group flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-surface/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <motion.span
            whileHover={{ rotate: 12, scale: 1.06 }}
            transition={{ duration: 0.2, ease: CALM_EASE }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-accent/10 text-accent"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </motion.span>
          <div className="min-w-0">
            <h2
              id="ai-summary-heading"
              className="text-[16px] font-semibold leading-tight text-foreground"
            >
              AI Summary
            </h2>
            {formattedTimestamp ? (
              <p className="mt-0.5 text-[12px] text-muted">
                Last updated: {formattedTimestamp}
              </p>
            ) : (
              <p className="mt-0.5 text-[12px] text-muted">
                Automatic overview of current helpdesk activity
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <AnimatePresence>
            {isRefreshing ? (
              <motion.span
                key="updating-pill"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: CALM_EASE }}
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted"
              >
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                Updating…
              </motion.span>
            ) : null}
          </AnimatePresence>

          <span
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-sm text-muted transition-[transform,colors] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:bg-hover group-hover:text-foreground',
              isExpanded && 'rotate-180'
            )}
            aria-hidden="true"
          >
            <ChevronDown className="h-4 w-4" />
          </span>
        </div>
      </button>

      {/* Accordion Body — CSS grid-rows avoids Framer Motion height:auto exit jank */}
      <div
        id="ai-summary-content"
        aria-hidden={!isExpanded}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          isExpanded
            ? 'grid-rows-[1fr] opacity-100'
            : 'pointer-events-none grid-rows-[0fr] opacity-0'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            className={cn(
              'border-t border-border px-5 pb-5 pt-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
              isExpanded ? 'translate-y-0' : '-translate-y-2'
            )}
          >
            {summaryQuery.isLoading || isRefreshing || (!hasSummary && data?.isUpdating) ? (
              <div className="space-y-3" aria-busy="true" aria-label="Generating AI summary">
                <div className="flex items-center gap-2 text-[12px] text-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
                  <span>
                    {hasSummary
                      ? 'Updating summary with the latest ticket activity…'
                      : 'Analyzing ticket data and preparing your summary…'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="space-y-3 rounded-sm border border-border bg-surface/60 p-4"
                    >
                      <div className="flex items-center gap-2 border-b border-border pb-2.5">
                        <Skeleton className="h-4 w-4 rounded-sm" />
                        <Skeleton className="h-4 w-32" />
                      </div>
                      <div className="space-y-2">
                        <Skeleton className="h-3.5 w-full" />
                        <Skeleton className="h-3.5 w-5/6" />
                        <Skeleton className="h-3.5 w-2/3" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : summaryQuery.isError && !hasSummary ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: CALM_EASE }}
                role="alert"
                className="flex items-start gap-2.5 rounded-sm border border-border bg-surface p-3.5 text-[13px]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="font-medium text-foreground">
                    AI summary is currently unavailable
                  </p>
                  <p className="text-[12px] text-muted">
                    {
                      extractApiError(
                        summaryQuery.error,
                        'Could not generate the summary right now. It will retry automatically on your next dashboard visit.'
                      ).message
                    }
                  </p>
                </div>
              </motion.div>
            ) : data?.summary?.isEmpty ? (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.22, ease: CALM_EASE }}
                className="text-[13px] text-muted"
              >
                No tickets have been submitted yet. Once tickets are created, an automatic AI
                overview will appear here.
              </motion.p>
            ) : data?.summary && data.summary.sections.length > 0 ? (
              <div className="space-y-3">
                {data.refreshError ? (
                  <motion.p
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: CALM_EASE }}
                    role="status"
                    className="flex items-center gap-1.5 text-[12px] text-amber-700 dark:text-amber-400"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Showing the previous summary because refreshing failed: {data.refreshError}
                    </span>
                  </motion.p>
                ) : null}

                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {SECTION_ORDER.map((sectionKey, sectionIdx) => {
                    const meta = SECTION_META[sectionKey];
                    const Icon = meta.icon;
                    const EmptyIcon = meta.emptyIcon;
                    const matched = data.summary?.sections.find((s) => s.key === sectionKey);
                    const items = matched?.items ?? [];

                    return (
                      <motion.div
                        key={sectionKey}
                        initial={{ opacity: 0, y: 14, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        whileHover={{ y: -2, transition: { duration: 0.28, ease: CALM_EASE } }}
                        transition={{
                          duration: 0.45,
                          delay: Math.min(sectionIdx * 0.12, 0.48),
                          ease: CALM_EASE,
                        }}
                        className="group/card flex flex-col rounded-sm border border-border bg-surface/60 p-4 transition-colors duration-150 hover:bg-surface"
                      >
                        <h3 className="mb-3 flex items-center gap-2 border-b border-border pb-2.5 text-[15px] font-semibold text-foreground">
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0 transition-transform duration-150 group-hover/card:scale-110',
                              meta.iconClassName
                            )}
                            aria-hidden="true"
                          />
                          <span>{matched?.title || meta.title}</span>
                        </h3>
                        {items.length > 0 ? (
                          <ul className="space-y-1.5 text-[13px] leading-relaxed text-foreground/90">
                            {items.map((item, idx) => (
                              <motion.li
                                key={`${sectionKey}-${idx}`}
                                initial={{ opacity: 0, x: -4 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{
                                  duration: 0.34,
                                  delay: Math.min(sectionIdx * 0.12 + idx * 0.06, 0.72),
                                  ease: CALM_EASE,
                                }}
                                className="flex items-start gap-2"
                              >
                                <span
                                  className={cn(
                                    'mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full',
                                    meta.bulletClassName
                                  )}
                                  aria-hidden="true"
                                />
                                <span>{item}</span>
                              </motion.li>
                            ))}
                          </ul>
                        ) : (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{
                              duration: 0.4,
                              delay: Math.min(sectionIdx * 0.12 + 0.14, 0.55),
                              ease: CALM_EASE,
                            }}
                            className="flex flex-1 flex-col items-center justify-center gap-2.5 py-5 text-center"
                          >
                            <span
                              className={cn(
                                'flex h-14 w-14 items-center justify-center rounded-full',
                                meta.emptyBadgeClassName
                              )}
                              aria-hidden="true"
                            >
                              <EmptyIcon className="h-8 w-8" />
                            </span>
                            <p className="max-w-[280px] text-[13px] leading-relaxed text-muted">
                              {meta.emptyMessage}
                            </p>
                          </motion.div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-muted">
                No summary insights are available right now.
              </p>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
