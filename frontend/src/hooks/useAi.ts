'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { AiDashboardSummaryResponse, AiSuggestedReplyResponse } from '@/types/api';

const AI_REQUEST_TIMEOUT_MS = 250000; // 4m 10s (slightly above backend Gemini timeout)

export const aiKeys = {
  dashboardSummary: ['ai', 'dashboard-summary'] as const,
};

export function useAiDashboardSummary(enabled = true) {
  return useQuery<AiDashboardSummaryResponse>({
    queryKey: aiKeys.dashboardSummary,
    queryFn: async () => {
      const res = await api.post<{ data: AiDashboardSummaryResponse }>(
        '/ai/dashboard-summary',
        undefined,
        { timeout: AI_REQUEST_TIMEOUT_MS }
      );
      return res.data.data;
    },
    enabled,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

export function useSuggestAiReply(ticketId: string) {
  return useMutation<AiSuggestedReplyResponse, unknown, void>({
    mutationFn: async () => {
      const res = await api.post<{ data: AiSuggestedReplyResponse }>(
        `/ai/tickets/${ticketId}/suggest-reply`,
        undefined,
        { timeout: AI_REQUEST_TIMEOUT_MS }
      );
      return res.data.data;
    },
    retry: false,
  });
}
