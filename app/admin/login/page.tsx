'use client';

import { useState, useEffect } from 'react';
import { Loader2, Lock, Mail, ArrowRight, AlertCircle, Eye, EyeOff, Shield } from 'lucide-react';
import Link from 'next/link';
import { LogoMark } from '@/components/ui/logo';
import { createClient } from '@/lib/supabase/client';
import { CONTACT } from '@/lib/contact';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [mfa, setMfa] = useState<{ factorId: string; challengeId: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  // On mount: clear old session-storage tokens (legacy token-based auth)
  useEffect(() => {
    sessionStorage.removeItem('admin_token');
    sessionStorage.removeItem('admin_email');
    sessionStorage.removeItem('admin_name');
    const params = new URLSearchParams(window.location.search);
    if (params.get('mfa') !== '1') return;
    const supabase = createClient();
    void (async () => {
      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal.data?.currentLevel === 'aal1' && aal.data?.nextLevel === 'aal2') {
        const factors = await supabase.auth.mfa.listFactors();
        const totp = factors.data?.totp?.find((factor) => factor.status === 'verified');
        if (!totp?.id) {
          setError('This admin login has MFA required, but no authenticator is enrolled.');
          return;
        }
        const challenge = await supabase.auth.mfa.challenge({ factorId: totp.id });
        if (challenge.error) {
          setError(challenge.error.message);
          return;
        }
        setMfa({ factorId: totp.id, challengeId: challenge.data.id });
      }
    })();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      const supabase = createClient();
      
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      
      if (signInError) {
        void fetch('/api/admin/login-event/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, success: false }),
        }).catch(() => {});
        throw signInError;
      }

      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal.data?.currentLevel === 'aal1' && aal.data?.nextLevel === 'aal2') {
        const factors = await supabase.auth.mfa.listFactors();
        const totp = factors.data?.totp?.find((factor) => factor.status === 'verified');
        if (!totp?.id) {
          throw new Error('This admin login has MFA required, but no authenticator is enrolled.');
        }
        const challenge = await supabase.auth.mfa.challenge({ factorId: totp.id });
        if (challenge.error) throw challenge.error;
        setMfa({ factorId: totp.id, challengeId: challenge.data.id });
        setLoading(false);
        return;
      }

      void fetch('/api/admin/login-event/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, success: true }),
      }).catch(() => {});

      window.location.href = '/admin/overview/';
      
    } catch (err) {
      let message = err instanceof Error ? err.message : 'Login failed';
      if (/Unexpected token|is not valid JSON|Failed to fetch/i.test(message)) {
        message =
          'Auth request blocked or returned HTML. Use https://www.elsxglobal.com/admin/login/ (same host as Auth) or Redeploy the latest auth/CSP fix.';
      }
      setError(message);
      if (message.toLowerCase().includes('invalid')) {
        setNeedsSetup(true);
      }
      setLoading(false);
    }
  };

  const handleMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfa) return;
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const verified = await supabase.auth.mfa.verify({
        factorId: mfa.factorId,
        challengeId: mfa.challengeId,
        code: totpCode.trim(),
      });
      if (verified.error) throw verified.error;
      void fetch('/api/admin/login-event/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, success: true }),
      }).catch(() => {});
      window.location.href = '/admin/overview/';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authenticator code was not accepted.');
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] overflow-y-auto flex items-start sm:items-center justify-center px-4 py-10 bg-[#070b12] text-slate-100">
      <div className="absolute inset-0 opacity-[0.06]" style={{
        backgroundImage: 'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
        backgroundSize: '40px 40px',
      }} />

      <div className="relative w-full max-w-[420px] z-10">
        <div className="mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-8 group">
            <LogoMark className="h-8 w-8" />
            <div className="text-left flex flex-col justify-center">
              <span className="text-lg font-semibold tracking-tight text-white">ELSxGlobal</span>
              <p className="text-[10px] text-slate-400 uppercase tracking-[0.16em]">Control plane</p>
            </div>
          </Link>
          <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">Staff sign in</p>
          <h1 className="text-2xl font-semibold tracking-tight text-white mt-2">Operations console</h1>
          <p className="text-sm text-slate-400 mt-2">Use your staff account. Access is limited to the role stored on the account.</p>
        </div>

        <div className="relative rounded-xl p-5 sm:p-7 bg-[#0d1422] border border-white/10">
          {mfa ? (
            <form onSubmit={handleMfa} className="space-y-4">
              <label className="text-sm font-medium text-slate-300 block">Authenticator code</label>
              <input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} required minLength={6} inputMode="numeric" autoComplete="one-time-code" className="w-full px-4 py-2.5 rounded-lg bg-[#070b12] border border-white/10 text-sm text-white tracking-widest focus:outline-none focus:ring-1 focus:ring-sky-400/50" />
              {error && <div className="text-sm text-red-400">{error}</div>}
              <button type="submit" disabled={loading} className="w-full px-4 py-3 rounded-lg bg-sky-400 text-slate-950 text-sm font-semibold disabled:opacity-50">Verify</button>
            </form>
          ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="text-sm font-medium text-slate-300 mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input id="admin-email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                  autoComplete="username"
                  placeholder={CONTACT.email.general}
                  className="w-full pl-11 pr-4 py-2.5 rounded-lg bg-[#070b12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400/50" />
              </div>
            </div>
            <div>
              <label htmlFor="admin-password" className="text-sm font-medium text-slate-300 mb-1.5 block">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input id="admin-password" name="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full pl-11 pr-11 py-2.5 rounded-lg bg-[#070b12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400/50" />
                <button type="button" onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {error && (
              <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <button type="submit" disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-sky-400 text-slate-950 font-semibold text-sm hover:bg-sky-300 transition-all disabled:opacity-50 group">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />}
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          )}
          {needsSetup && (
            <div className="mt-5 pt-5 border-t border-border text-center">
              <p className="text-sm text-muted-foreground mb-3">No admin account found yet?</p>
              <Link href="/admin/reset/" className="text-sm text-primary hover:underline font-medium">Initialize Master Admin Account</Link>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 mt-6 text-xs text-slate-500">
          <Shield className="h-3.5 w-3.5" />
          <span>Staff access is verified on the server for every request.</span>
        </div>
      </div>
    </div>
  );
}
