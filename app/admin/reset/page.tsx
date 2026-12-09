'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Logo } from '@/components/site/logo';
import { ShieldCheck, Loader2, Check, AlertCircle, ArrowRight, Lock, Mail } from 'lucide-react';
import Link from 'next/link';

/**
 * Emergency admin bootstrap UI.
 * Requires ADMIN_SETUP_SECRET via x-setup-secret — never hardcodes credentials.
 */
export default function AdminResetPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('admin@elsxglobal.com');
  const [password, setPassword] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [status, setStatus] = useState<{ type: 'idle' | 'success' | 'error'; message: string }>({
    type: 'idle',
    message: '',
  });

  const handleInitMasterAdmin = async () => {
    if (!email.trim() || password.length < 8 || !setupSecret.trim()) {
      setStatus({
        type: 'error',
        message: 'Email, password (min 8 chars), and ADMIN_SETUP_SECRET are required.',
      });
      return;
    }

    setLoading(true);
    setStatus({ type: 'idle', message: '' });

    try {
      const res = await fetch('/api/admin-setup/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-setup-secret': setupSecret.trim(),
        },
        body: JSON.stringify({
          action: 'setup',
          email: email.trim(),
          password,
          name: 'Master Admin',
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setStatus({
        type: 'success',
        message: `Master Admin ready. Sign in with ${email.trim()}.`,
      });

      setTimeout(() => {
        router.push('/admin/login');
      }, 1500);
    } catch (err: unknown) {
      setStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Initialization failed',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] overflow-y-auto flex items-start sm:items-center justify-center px-4 py-8 bg-background">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-6">
            <Logo className="h-9 w-9" />
            <span className="text-xl font-semibold">
              ELS<span className="text-primary">x</span>Global
            </span>
          </Link>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/30 mb-5">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-medium text-primary">Master Admin Console</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Initialize Master Admin</h1>
          <p className="text-sm text-muted-foreground mt-2">
            One-time bootstrap. Requires ADMIN_SETUP_SECRET from Coolify.
          </p>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-5 sm:p-8 border border-border shadow-xl space-y-4 w-full min-w-0">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-sm"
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
                placeholder="Min 8 characters"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-sm"
              />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Setup Secret</label>
            <input
              type="password"
              value={setupSecret}
              onChange={(e) => setSetupSecret(e.target.value)}
              placeholder="Paste ADMIN_SETUP_SECRET"
              autoComplete="off"
              className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-sm"
            />
          </div>

          {status.type !== 'idle' && (
            <div
              className={`p-3 rounded-xl text-sm flex items-start gap-2 ${
                status.type === 'success'
                  ? 'bg-green-500/10 text-green-500'
                  : 'bg-red-500/10 text-red-500'
              }`}
            >
              {status.type === 'success' ? (
                <Check className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          <button
            onClick={handleInitMasterAdmin}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Working...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" /> Initialize Master Admin
              </>
            )}
          </button>

          <Link
            href="/admin/login"
            className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5"
          >
            Back to login <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
