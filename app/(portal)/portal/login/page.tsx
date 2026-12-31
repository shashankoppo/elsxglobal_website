'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Mail, Lock, ArrowRight, Shield, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { AuthError, AuthScreen, authInputClass } from '@/components/portal/auth/AuthScreen';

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
  const [passkeyAvailable, setPasskeyAvailable] = useState(false);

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
        throw new Error('MFA is required but no authenticator is enrolled. Open Profile security after signing in, or contact support.');
      }
      setFactorId(totp.id);
      setMfaStep(true);
      setLoading(false);
      return;
    }
    finishLogin();
  };

  useEffect(() => {
    setPasskeyAvailable(typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined');
  }, []);

  useEffect(() => {
    if (searchParams.get('mfa') !== '1') return;
    const supabase = createClient();
    setLoading(true);
    void continueAfterSession(supabase)
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Authenticator check is required');
      })
      .finally(() => setLoading(false));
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
    } catch {
      setError(
        'The email code could not be sent. Try password sign-in, or contact support if this continues.'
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
      setError(
        err instanceof Error
          ? err.message
          : 'Passkey sign-in was refused. The auth service must have passkeys enabled for this site.'
      );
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

  const title = mfaStep ? 'Two-factor authentication' : emailCodeStep ? 'Email sign-in code' : 'Welcome back';
  const subtitle = mfaStep
    ? 'Enter the 6-digit code from your authenticator app'
    : emailCodeStep
      ? 'Nothing is signed in until this email code is accepted'
      : 'Sign in to your VaultHost client portal';

  return (
    <AuthScreen title={title} subtitle={subtitle}>
      {emailCodeStep && !mfaStep ? (
        <form onSubmit={handleVerifyEmailCode} className="space-y-4">
          <p className="text-sm text-muted-foreground">Enter the code sent to {email}.</p>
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
          <AuthError message={error} />
          <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
            Verify email code
          </button>
          <button type="button" className="w-full text-xs text-muted-foreground" onClick={() => { setEmailCodeStep(false); setError(''); }}>
            Back
          </button>
        </form>
      ) : !mfaStep ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block" htmlFor="portal-login-email">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                id="portal-login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="you@company.com"
                className={authInputClass}
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium" htmlFor="portal-login-password">Password</label>
              <Link href="/portal/forgot-password" className="text-xs text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                id="portal-login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Password"
                className={authInputClass}
              />
            </div>
          </div>
          <AuthError message={error} />
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
          <button type="button" disabled={loading} onClick={handleEmailCode} className="w-full px-4 py-2.5 rounded-xl border border-border text-sm font-medium disabled:opacity-50">
            Email me a sign-in code
          </button>
          {passkeyAvailable ? (
            <button type="button" disabled={loading} onClick={handlePasskey} className="w-full px-4 py-2.5 rounded-xl border border-border text-sm font-medium disabled:opacity-50">
              Sign in with a passkey
            </button>
          ) : (
            <p className="text-xs text-muted-foreground">This browser does not expose passkeys. Password or email code remains available.</p>
          )}
          <p className="text-[11px] text-muted-foreground">
            Passkey sign-in succeeds only when the auth service has passkeys enabled. A refused passkey is shown as a refusal.
          </p>
        </form>
      ) : (
        <form onSubmit={handleMfaVerify} className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block" htmlFor="portal-login-totp">Authenticator code</label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                id="portal-login-totp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                required
                minLength={6}
                maxLength={8}
                placeholder="123456"
                className={`${authInputClass} tracking-widest`}
              />
            </div>
          </div>
          <AuthError message={error} />
          <button
            type="submit"
            disabled={loading || totpCode.trim().length < 6}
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
    </AuthScreen>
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
