'use client';

import { useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { Loader2, Mail, ArrowRight, Shield, CheckCircle2, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/site/logo';

function ForgotPasswordContent() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      // Prefer www so recovery links land on the same host GoTrue SITE_URL uses.
      const origin =
        typeof window !== 'undefined' && window.location.hostname === 'elsxglobal.com'
          ? 'https://www.elsxglobal.com'
          : window.location.origin;
      const { error } = await createClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/portal/reset-password`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to send reset email';
      setError(
        /504|timeout|gateway|fetch/i.test(message)
          ? 'The mail server did not answer in time. Nothing was delivered. Wait a minute and try again.'
          : message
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
            <span className="text-xl font-semibold">ELS<span className="text-primary">x</span>Global</span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
          <p className="text-sm text-muted-foreground mt-2">We will send you a recovery link</p>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 w-full min-w-0">
          {sent ? (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setLoading(true);
                setError('');
                try {
                  const { error: otpError } = await createClient().auth.verifyOtp({
                    email,
                    token: code.trim(),
                    type: 'recovery',
                  });
                  if (otpError) throw otpError;
                  router.push('/portal/reset-password');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'That code was not accepted. Use the latest email.');
                } finally {
                  setLoading(false);
                }
              }}
            >
              <div className="text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-500/10 border border-green-500/20 mx-auto mb-4">
                  <CheckCircle2 className="h-7 w-7 text-green-500" />
                </div>
                <h2 className="text-lg font-semibold mb-2">Enter the code from the email</h2>
                <p className="text-sm text-muted-foreground mb-4">
                  We asked the mail server to send a 6-digit code to <span className="font-medium text-foreground">{email}</span>. If it arrives, enter it here. The link in that email opens the new-password page directly.
                </p>
              </div>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                minLength={6}
                maxLength={10}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit code"
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-base tracking-widest"
              />
              {error && <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">{error}</div>}
              <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Continue
              </button>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-1.5 block">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@company.com" autoComplete="email" className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40" />
                </div>
              </div>
              {error && <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">{error}</div>}
              <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {loading ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>
          )}
          <div className="mt-6 pt-6 border-t border-border text-center">
            <Link href="/portal/login" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to login
            </Link>
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground"><Shield className="h-3.5 w-3.5" />Recovery mail is sent only when the auth mailer answers. This page does not offer enterprise SSO.</div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}><ForgotPasswordContent /></Suspense>;
}
