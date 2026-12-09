'use client';

import { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Mail, Lock, User, ArrowRight, Shield, Check } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/site/logo';

function SignupContent() {
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const redirect = (!redirectParam || redirectParam === '/portal' || redirectParam === '/portal/') ? '/portal/dashboard/' : redirectParam;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    if (password.length < 6) { setError('Password must be at least 6 characters'); setLoading(false); return; }
    try {
      const { data, error } = await createClient().auth.signUp({
        email, password, options: { data: { full_name: fullName } },
      });
      if (error) throw error;
      if (data.session) {
        window.location.href = redirect;
        return;
      }
      const signedIn = await createClient().auth.signInWithPassword({ email, password });
      if (!signedIn.error && signedIn.data.session) {
        window.location.href = redirect;
        return;
      }
      if (data.user) {
        setAwaitingCode(true);
        setSuccess('Enter the code sent to your email. The account is not signed in until that code is accepted.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { error: verifyError } = await createClient().auth.verifyOtp({
        email,
        token: confirmCode.trim(),
        type: 'signup',
      });
      if (verifyError) throw verifyError;
      window.location.href = redirect;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That confirmation code was not accepted.');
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
          <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
          <p className="text-sm text-muted-foreground mt-2">Get access to the VaultHost client portal</p>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 w-full min-w-0">
          {awaitingCode ? (
            <form onSubmit={handleConfirm} className="space-y-4">
              <p className="text-sm text-muted-foreground">{success}</p>
              <input value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} required minLength={6} inputMode="numeric" autoComplete="one-time-code" placeholder="Email code" className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-base tracking-widest" />
              {error && <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">{error}</div>}
              <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Confirm email
              </button>
            </form>
          ) : (
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="John Doe" autoComplete="name" className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@company.com" autoComplete="email" className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="At least 6 characters" autoComplete="new-password" className="w-full min-w-0 pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40" />
              </div>
            </div>
            {error && <div className="text-sm text-red-500 bg-red-500/5 border border-red-500/20 rounded-lg p-3">{error}</div>}
            {success && <div className="text-sm text-green-500 bg-green-500/5 border border-green-500/20 rounded-lg p-3 flex items-center gap-2"><Check className="h-4 w-4" />{success}</div>}
            <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors disabled:opacity-50">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
          )}
          <div className="mt-6 pt-6 border-t border-border text-center">
            <p className="text-sm text-muted-foreground">Already have an account?{' '}
              <Link href={`/portal/login?redirect=${encodeURIComponent(redirect)}`} className="text-primary hover:underline font-medium">Sign in</Link>
            </p>
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground"><Shield className="h-3.5 w-3.5" />Secured by Supabase Auth</div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}><SignupContent /></Suspense>;
}
