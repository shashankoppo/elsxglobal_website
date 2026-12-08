'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Mail, Lock, ArrowRight, Shield, KeyRound } from 'lucide-react';
import Link from 'next/link';
import posthog from 'posthog-js';
import { Logo } from '@/components/site/logo';

function LoginContent() {
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const redirect =
    !redirectParam || redirectParam === '/portal' || redirectParam === '/portal/'
      ? '/portal/dashboard/'
      : redirectParam;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [mfaStep, setMfaStep] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const finishLogin = () => {
    window.location.href = redirect;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { data, error: signErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signErr) throw signErr;

      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const needsMfa =
        aal.data?.currentLevel === 'aal1' && aal.data?.nextLevel === 'aal2';

      if (needsMfa) {
        const factors = await supabase.auth.mfa.listFactors();
        const totp = factors.data?.totp?.[0];
        if (!totp?.id) {
          throw new Error('MFA is required but no TOTP factor is enrolled. Contact support.');
        }
        setFactorId(totp.id);
        setMfaStep(true);
        setLoading(false);
        return;
      }

      if (data.user?.id) {
        posthog.identify(data.user.id, { email: data.user.email ?? email });
        posthog.capture('user_logged_in', { mfa: false });
      }
      finishLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials');
      setLoading(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const verified = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code: totpCode.trim(),
      });
      if (verified.error) throw verified.error;
      if (verified.data.user?.id) {
        posthog.identify(verified.data.user.id, { email: verified.data.user.email ?? email });
        posthog.capture('user_logged_in', { mfa: true });
      }
      finishLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid authenticator code');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-6">
            <Logo className="h-9 w-9" />
            <span className="text-xl font-semibold">
              ELS<span className="text-primary">x</span>Global
            </span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mfaStep ? 'Two-factor authentication' : 'Welcome back'}
          </h1>
          <p className="text-sm text-muted-foreground mt-2">
            {mfaStep
              ? 'Enter the 6-digit code from your authenticator app'
              : 'Sign in to your VaultHost client portal'}
          </p>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-8">
          {!mfaStep ? (
            <form onSubmit={handleLogin} className="space-y-4">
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
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium">Password</label>
                  <Link href="/portal/forgot-password" className="text-xs text-primary hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="********"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
                  />
                </div>
              </div>
              {error && (
                <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleMfaVerify} className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-1.5 block">Authenticator code</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    required
                    minLength={6}
                    maxLength={8}
                    placeholder="123456"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>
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
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                {loading ? 'Verifying...' : 'Verify and continue'}
              </button>
              <button
                type="button"
                className="w-full text-xs text-muted-foreground hover:text-foreground"
                onClick={async () => {
                  await createClient().auth.signOut();
                  setMfaStep(false);
                  setTotpCode('');
                  setFactorId(null);
                  setError('');
                }}
              >
                Back to password sign-in
              </button>
            </form>
          )}
          {!mfaStep && (
            <div className="mt-6 pt-6 border-t border-border text-center">
              <p className="text-sm text-muted-foreground">
                Don&apos;t have an account?{' '}
                <Link
                  href={`/portal/signup?redirect=${encodeURIComponent(redirect)}`}
                  className="text-primary hover:underline font-medium"
                >
                  Create one
                </Link>
              </p>
            </div>
          )}
        </div>
        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground">
          <Shield className="h-3.5 w-3.5" />
          Secured by Supabase Auth
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
