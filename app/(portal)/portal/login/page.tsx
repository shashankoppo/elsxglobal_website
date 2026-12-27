'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Mail, Lock, ArrowRight, Shield, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/site/logo';

function LoginContent() {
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

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailCodeStep, setEmailCodeStep] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [mfaStep, setMfaStep] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const finishLogin = () => {
    window.location.href = redirect;
  };

  const continueAfterSession = async (supabase: ReturnType<typeof createClient>) => {
    const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsMfa = aal.data?.currentLevel === 'aal1' && aal.data?.nextLevel === 'aal2';
    if (needsMfa) {
      const factors = await supabase.auth.mfa.listFactors();
      const totp = factors.data?.totp?.find((factor) => factor.status === 'verified') || factors.data?.totp?.[0];
      if (!totp?.id) {
        throw new Error('MFA is required but no authenticator is enrolled. Contact support.');
      }
      setFactorId(totp.id);
      setMfaStep(true);
      setLoading(false);
      return;
    }
    finishLogin();
  };

  useEffect(() => {
    if (searchParams.get('mfa') !== '1') return;
    const supabase = createClient();
    void continueAfterSession(supabase).catch((err) => {
      setError(err instanceof Error ? err.message : 'Authenticator check is required');
    });
    // Resume AAL2 when middleware bounced an enrolled session back to login.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEmailCode = async () => {
    if (!email) {
      setError('Enter the email address first.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (otpError) throw otpError;
      setEmailCodeStep(true);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The email code could not be sent. Set SMTP_HOST in Coolify and redeploy the auth service.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: emailCode.trim(),
        type: 'email',
      });
      if (verifyError) throw verifyError;
      await continueAfterSession(supabase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That email code was not accepted.');
      setLoading(false);
    }
  };

  const handlePasskey = async () => {
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { error: passkeyError } = await supabase.auth.signInWithPasskey();
      if (passkeyError) throw passkeyError;
      await continueAfterSession(supabase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey sign-in was refused. The auth service must have passkeys enabled for this site.');
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { error: signErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signErr) throw signErr;
      await continueAfterSession(supabase);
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
      finishLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid authenticator code');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] overflow-y-auto flex items-start sm:items-center justify-center px-4 py-6 sm:py-12">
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

        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 w-full min-w-0">
          {emailCodeStep && !mfaStep ? (
            <form onSubmit={handleVerifyEmailCode} className="space-y-4">
              <p className="text-sm text-muted-foreground">Enter the code sent to {email}. Nothing is signed in until this code is accepted.</p>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value)}
                required
                minLength={6}
                maxLength={10}
                placeholder="Email code"
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-base tracking-widest"
              />
              {error && <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">{error}</div>}
              <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                Verify email code
              </button>
              <button type="button" className="w-full text-xs text-muted-foreground" onClick={() => { setEmailCodeStep(false); setError(''); }}>Back</button>
            </form>
          ) : !mfaStep ? (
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
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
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
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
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
              <button type="button" disabled={loading} onClick={handleEmailCode} className="w-full px-4 py-2.5 rounded-xl border border-border text-sm font-medium">
                Email me a sign-in code
              </button>
              <button type="button" disabled={loading} onClick={handlePasskey} className="w-full px-4 py-2.5 rounded-xl border border-border text-sm font-medium">
                Sign in with a passkey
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
                    className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-primary/20"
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
