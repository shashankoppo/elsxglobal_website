'use client';

import { useState, Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Mail, Lock, User, ArrowRight, Shield, Check } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/site/logo';

function SignupContent() {
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const safeRedirect =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : '';
  const redirect =
    !safeRedirect || safeRedirect === '/portal' || safeRedirect === '/portal/'
      ? '/portal/dashboard/'
      : safeRedirect;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [mailConfigured, setMailConfigured] = useState<boolean | null>(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    const tokenHash = searchParams.get('token_hash');
    const emailFromLink = searchParams.get('email');
    const type = searchParams.get('type');
    if (emailFromLink) setEmail(emailFromLink);
    if (!tokenHash || (type !== 'signup' && type !== 'email')) return;
    let cancelled = false;
    (async () => {
      try {
        const { error: verifyError } = await createClient().auth.verifyOtp({
          token_hash: tokenHash,
          type: type === 'email' ? 'email' : 'signup',
        });
        if (cancelled) return;
        if (verifyError) {
          setError(verifyError.message);
          return;
        }
        window.location.href = redirect;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Confirmation link was not accepted');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams, redirect]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/mail-status')
      .then((r) => r.json())
      .then((body) => {
        if (cancelled) return;
        setMailConfigured(Boolean(body?.data?.configured));
      })
      .catch(() => {
        if (!cancelled) setMailConfigured(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const verifySignupCode = async (token: string) => {
    const supabase = createClient();
    const primary = await supabase.auth.verifyOtp({
      email,
      token: token.trim(),
      type: 'email',
    });
    if (!primary.error) return;
    const fallback = await supabase.auth.verifyOtp({
      email,
      token: token.trim(),
      type: 'signup',
    });
    if (fallback.error) throw fallback.error;
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      setLoading(false);
      return;
    }
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: `${window.location.origin}/portal/login`,
        },
      });
      if (error) throw error;

      if (data.session) {
        await fetch('/api/auth/signup-complete/', { method: 'POST' }).catch(() => undefined);
        window.location.href = redirect;
        return;
      }

      // Supabase returns a user with empty identities when the email is already registered.
      const identities = data.user?.identities ?? [];
      if (data.user && identities.length === 0) {
        setError(
          'An account with this email already exists. Sign in with your password, or use Forgot password.'
        );
        return;
      }

      const signedIn = await supabase.auth.signInWithPassword({ email, password });
      if (!signedIn.error && signedIn.data.session) {
        window.location.href = redirect;
        return;
      }

      if (data.user) {
        if (mailConfigured === false) {
          setError(
            'This account needs email confirmation, but the confirmation email could not be sent. Contact support if this continues.'
          );
          setAwaitingCode(true);
          setSuccess('Waiting for mail delivery to be configured.');
          return;
        }
        setAwaitingCode(true);
        setResendIn(60);
        setSuccess(
          mailConfigured
            ? `If mail is working, a 6-digit code is on its way to ${email}. Check inbox and spam. You are not signed in until that code is accepted. If nothing arrives within a minute, the send failed even though the account exists — use Resend.`
            : `A code was requested for ${email}, but this server has not confirmed SMTP. If nothing arrives, mail is not configured.`
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create account';
      setError(
        /504|timeout|gateway|fetch failed|network/i.test(message)
          ? 'The mail server did not answer (504). The account was not confirmed and no code was delivered. Wait a minute and try again. If this keeps happening, SMTP on the auth service is down.'
          : message
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await verifySignupCode(confirmCode);
      window.location.href = redirect;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'That confirmation code was not accepted. Request a new code and use the latest 6-digit number from the email.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendIn > 0) return;
    setLoading(true);
    setError('');
    try {
      const { error: resendError } = await createClient().auth.resend({
        type: 'signup',
        email,
      });
      if (resendError) throw resendError;
      setResendIn(60);
      setSuccess(`A new 6-digit code was requested for ${email}. Use only the latest email.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The code could not be resent. SMTP must be working on the auth service.'
      );
    } finally {
      setLoading(false);
    }
  };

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
          <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
          <p className="text-sm text-muted-foreground mt-2">Get access to the VaultHost client portal</p>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 w-full min-w-0">
          {awaitingCode ? (
            <form onSubmit={handleConfirm} className="space-y-4">
              <p className="text-sm text-muted-foreground">{success}</p>
              <input
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                required
                minLength={6}
                maxLength={10}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit email code"
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-base tracking-widest"
              />
              {error && (
                <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Confirm email
              </button>
              <button
                type="button"
                disabled={loading || resendIn > 0}
                onClick={handleResend}
                className="w-full px-4 py-2.5 rounded-xl border border-border text-sm font-medium disabled:opacity-50"
              >
                {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
              </button>
              <button
                type="button"
                className="w-full text-xs text-muted-foreground"
                onClick={() => {
                  setAwaitingCode(false);
                  setConfirmCode('');
                  setError('');
                  setSuccess('');
                }}
              >
                Back
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-1.5 block">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    placeholder="John Doe"
                    autoComplete="name"
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="you@company.com"
                    autoComplete="email"
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1.5 block">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="At least 6 characters"
                    autoComplete="new-password"
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              {error && (
                <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                  {error}
                </div>
              )}
              {success && (
                <div className="text-sm text-green-500 bg-green-500/5 border border-green-500/20 rounded-lg p-3 flex items-center gap-2">
                  <Check className="h-4 w-4" />
                  {success}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}
          <div className="mt-6 pt-6 border-t border-border text-center">
            <p className="text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link
                href={`/portal/login?redirect=${encodeURIComponent(redirect)}`}
                className="text-primary hover:underline font-medium"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground">
          <Shield className="h-3.5 w-3.5" />
          Email confirmation when mail is configured. This page does not offer enterprise SSO.
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <SignupContent />
    </Suspense>
  );
}
