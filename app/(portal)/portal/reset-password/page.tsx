'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Lock, ArrowRight, Shield, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/site/logo';

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) {
        setHasSession(true);
        setChecking(false);
        setError('');
      }
    });

    const claimRecovery = async () => {
      try {
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type');
        const code = searchParams.get('code');

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          if (!cancelled) {
            setHasSession(true);
            setChecking(false);
          }
          return;
        }

        const otp = searchParams.get('token');
        if (otp && type === 'recovery' && searchParams.get('email')) {
          const { error: otpError } = await supabase.auth.verifyOtp({
            email: searchParams.get('email') || '',
            token: otp,
            type: 'recovery',
          });
          if (otpError) throw otpError;
          if (!cancelled) {
            setHasSession(true);
            setChecking(false);
          }
          window.history.replaceState({}, '', '/portal/reset-password');
          return;
        }

        if (tokenHash && (type === 'recovery' || type === 'email' || type === 'signup')) {
          const otpType = type === 'email' ? 'email' : type === 'signup' ? 'signup' : 'recovery';
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (verifyError) throw verifyError;
          if (!cancelled) {
            setHasSession(true);
            setChecking(false);
          }
          // Drop the one-time params so a refresh does not reuse a spent hash.
          window.history.replaceState({}, '', '/portal/reset-password');
          return;
        }

        // Older links put tokens in the URL hash.
        if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
          const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
          if (hash.get('access_token') && hash.get('refresh_token')) {
            const { error: setError } = await supabase.auth.setSession({
              access_token: hash.get('access_token')!,
              refresh_token: hash.get('refresh_token')!,
            });
            if (setError) throw setError;
            if (!cancelled) {
              setHasSession(true);
              setChecking(false);
            }
            window.history.replaceState({}, '', '/portal/reset-password');
            return;
          }
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!cancelled) {
          setHasSession(Boolean(session));
          setChecking(false);
        }
      } catch (err) {
        if (!cancelled) {
          setHasSession(false);
          setChecking(false);
          setError(
            err instanceof Error
              ? err.message
              : 'This reset link is invalid or has already been used. Request a new one.'
          );
        }
      }
    };

    void claimRecovery();
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [searchParams]);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setSuccess(true);
      setTimeout(() => router.push('/portal/login'), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-[100dvh] overflow-y-auto flex items-center justify-center px-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] overflow-y-auto flex items-start sm:items-center justify-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-6">
            <Logo className="h-9 w-9" />
            <span className="text-xl font-semibold">
              ELS<span className="text-primary">x</span>Global
            </span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
          <p className="text-sm text-muted-foreground mt-2">Enter your new password below</p>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 w-full min-w-0">
          {success ? (
            <div className="text-center py-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-500/10 border border-green-500/20 mx-auto mb-4">
                <CheckCircle2 className="h-7 w-7 text-green-500" />
              </div>
              <h2 className="text-lg font-semibold mb-2">Password Reset Successfully</h2>
              <p className="text-sm text-muted-foreground mb-6">
                Your password has been updated. You will be redirected to the login page.
              </p>
              <Link
                href="/portal/login"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm"
              >
                <ArrowRight className="h-4 w-4" /> Go to Login
              </Link>
            </div>
          ) : !hasSession ? (
            <div className="text-center py-4 space-y-4">
              <p className="text-sm text-muted-foreground">
                {error ||
                  'This page requires a valid password reset link. If you need to reset your password, please request a new reset link.'}
              </p>
              <Link
                href="/portal/forgot-password"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm"
              >
                Request Reset Link
              </Link>
            </div>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              {error && (
                <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                  {error}
                </div>
              )}
              <div>
                <label className="text-sm font-medium mb-1.5 block">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {loading ? 'Updating...' : 'Reset Password'}
              </button>
            </form>
          )}
        </div>
        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground">
          <Shield className="h-3.5 w-3.5" />
          A valid recovery session is required. This page does not offer enterprise SSO.
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
