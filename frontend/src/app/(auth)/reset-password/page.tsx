'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, LifeBuoy, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { CALM_EASE } from '@/components/ui/motion';
import { api } from '@/lib/api';
import { extractApiError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters')
      .max(128, 'Password cannot exceed 128 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setServerError(null);
    if (!token) {
      setServerError('Reset token is missing. Please request a new password reset link.');
      return;
    }

    try {
      const res = await api.post<{ message: string }>('/auth/reset-password', {
        token,
        password: values.password,
      });
      toast.success(res.data?.message || 'Password reset successfully');
      router.replace('/login');
    } catch (error) {
      const parsed = extractApiError(error, 'Unable to reset password');
      setServerError(parsed.message);
      for (const [field, message] of Object.entries(parsed.fieldErrors)) {
        if (field === 'password') {
          setError(field, { message });
        }
      }
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: CALM_EASE }}
      className="w-full max-w-[420px] rounded-md border border-border bg-background p-8 sm:p-9"
    >
      <div className="mb-7 space-y-3">
        <div className="inline-flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-accent text-white">
            <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-foreground">
            Helpdesk
          </span>
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[20px] font-semibold text-foreground">Set a new password</h1>
          <p className="text-[13px] leading-relaxed text-muted">
            Choose a strong new password for your account.
          </p>
        </div>
      </div>

      <AnimatePresence>
        {serverError || !token ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            role="alert"
            className="mb-5 rounded-sm border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {serverError ||
              'Reset token is missing or invalid. Please request a new password reset link.'}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="password" className="block text-[13px] font-medium text-foreground">
            New password
          </label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 6 characters"
              className="h-10 pr-10"
              aria-invalid={Boolean(errors.password)}
              disabled={!token}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted transition-colors duration-150 hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password ? (
            <p className="text-[12px] text-red-600 dark:text-red-400">{errors.password.message}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor="confirmPassword"
            className="block text-[13px] font-medium text-foreground"
          >
            Confirm new password
          </label>
          <div className="relative">
            <Input
              id="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              className="h-10 pr-10"
              aria-invalid={Boolean(errors.confirmPassword)}
              disabled={!token}
              {...register('confirmPassword')}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted transition-colors duration-150 hover:text-foreground"
            >
              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword ? (
            <p className="text-[12px] text-red-600 dark:text-red-400">
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        <div className="pt-1">
          <Button type="submit" disabled={isSubmitting || !token} className="h-10 w-full">
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Resetting password…
              </>
            ) : (
              'Reset password'
            )}
          </Button>
        </div>
      </form>

      <p className="mt-6 border-t border-border pt-5 text-center text-[13px] text-muted">
        Need a new link?{' '}
        <Link href="/forgot-password" className="font-medium text-accent hover:underline">
          Request reset
        </Link>
      </p>
    </motion.div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex w-full max-w-[420px] items-center justify-center rounded-md border border-border bg-background p-8 sm:p-9">
          <Loader2 className="h-5 w-5 animate-spin text-muted" aria-hidden="true" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
