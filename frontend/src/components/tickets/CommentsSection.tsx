'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, MessageSquare, Send, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { CALM_EASE } from '@/components/ui/motion';
import { useAddComment, useTicketComments } from '@/hooks/useTicketDetail';
import { useSuggestAiReply } from '@/hooks/useAi';
import { useAuth } from '@/hooks/useAuth';
import { extractApiError } from '@/lib/errors';
import { formatRelativeTime, getInitials } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { SimpleTooltip } from '@/components/ui/tooltip';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';

const commentSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(3000, 'Comment cannot exceed 3000 characters'),
});

type CommentFormValues = z.infer<typeof commentSchema>;

interface CommentsSectionProps {
  ticketId: string;
  enableAiReply?: boolean;
}

export function CommentsSection({ ticketId, enableAiReply = false }: CommentsSectionProps) {
  const { user } = useAuth();
  const canUseAiReply = enableAiReply && user?.role === 'admin';
  const [pendingAiReply, setPendingAiReply] = useState<string | null>(null);

  const commentsQuery = useTicketComments(ticketId);
  const addComment = useAddComment(ticketId);
  const suggestAiReply = useSuggestAiReply(ticketId);
  const commentsListRef = useRef<HTMLDivElement>(null);
  const prevCommentCountRef = useRef<number | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CommentFormValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { message: '' },
  });

  const applyDraftReply = (replyText: string) => {
    setValue('message', replyText, { shouldDirty: true, shouldValidate: true });
    setFocus('message');
    toast.success('AI reply drafted. Review and edit before posting.');
  };

  const handleGenerateAiReply = async () => {
    if (!canUseAiReply || suggestAiReply.isPending) {
      return;
    }

    try {
      const result = await suggestAiReply.mutateAsync();
      const suggestedReply = result.reply?.trim();

      if (!suggestedReply) {
        toast.error('AI could not generate a reply for this ticket. Please try again.');
        return;
      }

      const currentDraft = getValues('message').trim();
      if (currentDraft.length > 0) {
        setPendingAiReply(suggestedReply);
        return;
      }

      applyDraftReply(suggestedReply);
    } catch (error) {
      toast.error(
        extractApiError(error, 'Failed to generate AI reply. Your current text was preserved.')
          .message
      );
    }
  };

  const onSubmit = async (values: CommentFormValues) => {
    try {
      await addComment.mutateAsync(values.message);
      reset();
      toast.success('Comment added');
    } catch (error) {
      toast.error(extractApiError(error, 'Failed to post comment').message);
    }
  };

  const comments = commentsQuery.data ?? [];

  useEffect(() => {
    if (commentsQuery.isLoading) {
      return;
    }

    const prevCount = prevCommentCountRef.current;
    prevCommentCountRef.current = comments.length;

    // Scroll to the newest comment when a new one is added after initial load
    if (prevCount !== null && comments.length > prevCount && commentsListRef.current) {
      commentsListRef.current.scrollTo({
        top: commentsListRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [comments.length, commentsQuery.isLoading]);

  return (
    <section aria-labelledby="comments-heading" className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 id="comments-heading" className="text-[16px] font-semibold text-foreground">
          Comments
          {!commentsQuery.isLoading ? (
            <span className="ml-2 text-[13px] font-normal text-muted">({comments.length})</span>
          ) : null}
        </h2>
      </div>

      {/* Comments list */}
      {commentsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="rounded-md border border-border bg-background p-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-7 w-7 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-4 w-5/6" />
            </div>
          ))}
        </div>
      ) : commentsQuery.isError ? (
        <ErrorState
          title="Could not load comments"
          message={extractApiError(commentsQuery.error).message}
          onRetry={() => {
            void commentsQuery.refetch();
          }}
        />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Add a reply below to share updates or ask a question."
          className="py-8"
        />
      ) : (
        <div
          ref={commentsListRef}
          className="max-h-[440px] space-y-3 overflow-y-auto pr-1.5"
        >
          {comments.map((comment) => {
            const authorName = comment.author?.name || 'Unknown';
            const authorRole = comment.author?.role || 'user';
            const isOptimistic = comment._id.startsWith('optimistic-');

            return (
              <motion.article
                key={comment._id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: CALM_EASE }}
                className="rounded-md border border-border bg-background p-4 transition-colors duration-150"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-[11px] font-semibold tracking-tight text-indigo-700 ring-1 ring-inset ring-indigo-600/25 dark:bg-indigo-400/20 dark:text-indigo-200 dark:ring-indigo-300/35">
                      {getInitials(authorName)}
                    </span>
                    <span className="truncate text-[13px] font-medium text-foreground">
                      {authorName}
                    </span>
                    <Badge
                      tone={authorRole === 'admin' ? 'accent' : 'neutral'}
                      className="capitalize"
                    >
                      {authorRole}
                    </Badge>
                  </div>
                  <SimpleTooltip label={new Date(comment.createdAt).toLocaleString()}>
                    <time
                      dateTime={comment.createdAt}
                      className="shrink-0 cursor-default text-[12px] text-muted"
                    >
                      {isOptimistic ? 'Sending…' : formatRelativeTime(comment.createdAt)}
                    </time>
                  </SimpleTooltip>
                </div>
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-foreground">
                  {comment.message}
                </p>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Add comment form */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="rounded-md border border-border bg-surface p-4 space-y-3"
      >
        <label htmlFor="comment-message" className="block text-[13px] font-medium text-foreground">
          Add a comment
        </label>
        <Textarea
          id="comment-message"
          rows={3}
          placeholder="Write a reply…"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.message)}
          {...register('message')}
        />
        {errors.message ? (
          <p className="text-[12px] text-red-600 dark:text-red-400">{errors.message.message}</p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canUseAiReply ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={suggestAiReply.isPending || isSubmitting}
              onClick={() => {
                void handleGenerateAiReply();
              }}
            >
              {suggestAiReply.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />
                  Generating…
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Generate AI Reply
                </>
              )}
            </Button>
          ) : null}

          <Button type="submit" size="sm" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Posting…
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Post comment
              </>
            )}
          </Button>
        </div>
      </form>

      {canUseAiReply ? (
        <Dialog
          open={pendingAiReply !== null}
          onOpenChange={(open) => {
            if (!open) {
              setPendingAiReply(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Replace existing comment draft?</DialogTitle>
              <DialogDescription>
                Your comment box already contains text. Replacing it will overwrite your current
                draft with the AI-suggested reply below.
              </DialogDescription>
            </DialogHeader>

            {pendingAiReply ? (
              <div className="max-h-48 overflow-y-auto rounded-sm border border-border bg-surface p-3 text-[13px] leading-relaxed text-foreground whitespace-pre-wrap">
                {pendingAiReply}
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPendingAiReply(null)}
              >
                Keep my draft
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (pendingAiReply) {
                    applyDraftReply(pendingAiReply);
                  }
                  setPendingAiReply(null);
                }}
              >
                Replace draft
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  );
}

