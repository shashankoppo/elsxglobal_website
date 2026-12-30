'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/lib/supabase';
import { User, Shield, Key, Save, Lock, Smartphone, CheckCircle2, AlertTriangle, Copy, Trash2, Plus, Loader2 } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { QRCodeSVG } from 'qrcode.react';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { deskCommsById } from '@/lib/portal/desk-comms';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

const DESK_WORKFLOW_ID = 'profile';

const PROFILE_PLAN = deskCommsById('profile');
const API_TOKENS_PLAN = deskCommsById('api-tokens');

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'api-keys'>('profile');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [passkeys, setPasskeys] = useState<{ id: string; friendly_name?: string; created_at: string }[]>([]);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [enrollingMfa, setEnrollingMfa] = useState(false);
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  // Form states
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('India');
  const [company, setCompany] = useState('');
  const [gstin, setGstin] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // API Keys state
  const [apiKeys, setApiKeys] = useState<Array<{ id: string; name?: string; key_prefix?: string; created_at?: string }>>([]);
  const [generatingKey, setGeneratingKey] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState('');

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const loadUserData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user) {
        setUser(null);
        setLoading(false);
        return;
      }

      const currentUser = authData.user;
      setUser(currentUser);
      setEmail(currentUser.email || '');

      const meta = currentUser.user_metadata || {};
      let profile = null;
      try {
        const res = await fetch('/api/portal/profile', { cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        profile = res.ok ? json.data?.profile || null : null;
      } catch (err) {
        console.warn('user_profiles query:', err);
      }

      setDisplayName(profile?.display_name || profile?.full_name || meta.display_name || meta.full_name || '');
      setPhone(profile?.phone || meta.phone || '');
      setCountry(profile?.country || meta.country || 'India');
      setCompany(profile?.company || meta.company || '');
      setGstin(profile?.gstin || meta.gstin || '');

      try {
        const keysRes = await fetch('/api/portal/api-keys', { cache: 'no-store' });
        const keysJson = await keysRes.json().catch(() => ({}));
        if (keysRes.ok) setApiKeys(keysJson.data?.keys || []);
        else setApiKeys([]);
      } catch (err) {
        console.warn('api_keys query:', err);
        setApiKeys([]);
      }

      try {
        const { data: factorsData } = await supabase.auth.mfa.listFactors();
        const verifiedTotp = factorsData?.totp?.find((f) => f.status === 'verified');
        setMfaEnabled(Boolean(verifiedTotp));
        setMfaFactorId(verifiedTotp?.id ?? null);
      } catch (err) {
        console.warn('mfa listFactors:', err);
      }

      try {
        const listed = await supabase.auth.passkey.list();
        if (!listed.error && Array.isArray(listed.data)) setPasskeys(listed.data);
        else setPasskeys([]);
      } catch (err) {
        console.warn('passkey list:', err);
      }
    } catch (e) {
      console.error('Error fetching profile:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({
    path: '/portal/profile',
    onRemoteChange: () => void loadUserData(true),
  });

  useEffect(() => {
    void loadUserData();
  }, [loadUserData]);

  const handleStartTotpEnrollment = async () => {
    setEnrollingMfa(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'VaultHost Authenticator',
      });
      if (error) throw error;
      setMfaFactorId(data.id);
      setTotpUri(data.totp.uri);
      setTotpSecret(data.totp.secret);
      setToast({ type: 'success', message: 'Scan the QR code, then enter a 6-digit code to verify.' });
    } catch (e: any) {
      setToast({
        type: 'error',
        message: e?.message || 'Unable to start TOTP enrollment. Ensure MFA is enabled on GoTrue.',
      });
    } finally {
      setEnrollingMfa(false);
    }
  };

  const handleVerifyTotp = async () => {
    if (!mfaFactorId || totpCode.trim().length < 6) {
      setToast({ type: 'error', message: 'Enter the 6-digit code from your authenticator app.' });
      return;
    }
    setVerifyingMfa(true);
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (challenge.error) throw challenge.error;
      const verified = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.data.id,
        code: totpCode.trim(),
      });
      if (verified.error) throw verified.error;
      setMfaEnabled(true);
      setTotpUri(null);
      setTotpSecret(null);
      setTotpCode('');
      setToast({ type: 'success', message: 'Two-factor authentication is now enabled.' });
    } catch (e: any) {
      setToast({ type: 'error', message: e?.message || 'Invalid TOTP code. Try again.' });
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleRegisterPasskey = async () => {
    setEnrollingMfa(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.registerPasskey();
      if (error) throw error;
      const listed = await supabase.auth.passkey.list();
      if (!listed.error && Array.isArray(listed.data)) setPasskeys(listed.data);
      setToast({ type: 'success', message: 'Passkey saved on this account. You can use it on the sign-in page.' });
    } catch (e) {
      setToast({
        type: 'error',
        message: e instanceof Error ? e.message : 'Passkey registration was refused. The auth service must allow passkeys for this site.',
      });
    } finally {
      setEnrollingMfa(false);
    }
  };

  const handleDeletePasskey = async (passkeyId: string) => {
    setEnrollingMfa(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.passkey.delete({ passkeyId });
      if (error) throw error;
      setPasskeys((rows) => rows.filter((row) => row.id !== passkeyId));
      setToast({ type: 'success', message: 'Passkey removed from this account.' });
    } catch (e) {
      setToast({
        type: 'error',
        message: e instanceof Error ? e.message : 'That passkey could not be removed.',
      });
    } finally {
      setEnrollingMfa(false);
    }
  };

  const handleUnenrollTotp = async () => {
    if (!mfaFactorId) return;
    setVerifyingMfa(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.unenroll({ factorId: mfaFactorId });
      if (error) throw error;
      setMfaEnabled(false);
      setMfaFactorId(null);
      setTotpUri(null);
      setTotpSecret(null);
      setToast({ type: 'success', message: 'Two-factor authentication disabled.' });
    } catch (e: any) {
      setToast({ type: 'error', message: e?.message || 'Unable to disable TOTP.' });
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const res = await fetch('/api/portal/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: displayName, phone, country, company, gstin }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = typeof json.error === 'string' ? json.error : json.error?.message;
        throw new Error(message || 'Failed to update profile.');
      }
      const saved = json.data?.profile;
      if (saved) {
        setDisplayName(saved.display_name || '');
        setPhone(saved.phone || '');
        setCountry(saved.country || '');
        setCompany(saved.company || '');
        setGstin(saved.gstin || '');
      }
      setToast({ type: 'success', message: 'Profile updated successfully.' });
    } catch (e: any) {
      setToast({ type: 'error', message: e.message || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) {
      setToast({ type: 'error', message: 'This login has no email, so the password cannot be changed here.' });
      return;
    }
    if (!currentPassword) {
      setToast({ type: 'error', message: 'Enter your current password.' });
      return;
    }
    if (!newPassword) {
      setToast({ type: 'error', message: 'Please enter a new password.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setToast({ type: 'error', message: 'Passwords do not match.' });
      return;
    }
    if (newPassword.length < 6) {
      setToast({ type: 'error', message: 'Password must be at least 6 characters long.' });
      return;
    }
    setSavingPassword(true);
    try {
      const supabase = createClient();
      const reauth = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (reauth.error) {
        throw new Error('Current password is incorrect.');
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setToast({ type: 'success', message: 'Password updated successfully.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (e: any) {
      setToast({ type: 'error', message: e.message || 'Failed to update password.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleGenerateApiKey = async () => {
    if (!user) {
      setToast({ type: 'error', message: 'Please sign in to generate an API key.' });
      return;
    }
    setGeneratingKey(true);
    try {
      const res = await fetch('/api/portal/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `Default Key (${new Date().toLocaleDateString()})` }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data?.key) {
        setToast({ type: 'error', message: json.error || 'The API key was not saved.' });
        return;
      }
      setApiKeys((prev) => [json.data.key, ...prev]);
      const secret = typeof json.data.secret === 'string' ? json.data.secret : '';
      setRevealedSecret(secret);
      setToast({
        type: secret ? 'success' : 'error',
        message: secret
          ? 'Copy the API key now. It is shown once and is not stored in plaintext.'
          : 'The key was saved, but the secret was not returned. Create a new key if you need the secret.',
      });
    } catch (e: unknown) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : 'Failed to generate API Key.' });
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    try {
      const res = await fetch(`/api/portal/api-keys?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) {
        setToast({ type: 'error', message: 'Failed to revoke API key.' });
        return;
      }
      setApiKeys((prev) => prev.filter((k) => k.id !== id));
      setToast({ type: 'success', message: 'API key revoked.' });
    } catch {
      setToast({ type: 'error', message: 'Failed to revoke API key.' });
    }
  };

  const handleCopyKey = (keyString: string) => {
    navigator.clipboard.writeText(keyString);
    setToast({ type: 'success', message: 'Key copied to clipboard.' });
  };

  if (loading) {
    return (
      <div className="v4-page max-w-5xl mx-auto px-4 py-10 text-sm text-text-muted-v4">
        Loading your account…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="v4-page max-w-5xl mx-auto px-4 py-10">
        <p className="text-sm text-text-secondary-v4 mb-4">Sign in to see your email and change your password.</p>
        <a href="/portal/login" className="text-sm text-signal hover:underline">Sign in</a>
      </div>
    );
  }

  const emailConfirmed = Boolean(user.email_confirmed_at);

  return (
    <div className="v4-page max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 mb-8">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-signal/20 border border-signal text-signal flex items-center justify-center text-2xl sm:text-3xl font-bold shrink-0">
          {(displayName || email || 'U').substring(0, 2).toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary-v4 mb-1">Profile & Security</h1>
          <div className="text-text-muted-v4">Manage your account settings and preferences</div>
          <div className="text-xs text-text-muted-v4 mt-1">
            Live sync {live ? 'connected' : 'reconnecting'}
            {PROFILE_PLAN?.honesty ? ` · ${PROFILE_PLAN.honesty}` : ''}
          </div>
          <div className="mt-3 space-y-2">
            <ProviderStatusBanner connected={Boolean(user)} provider="Profile" detail="Profile writes stay on the signed-in user. API key secrets are shown once." />
      <DeskWorkflow deskId={DESK_WORKFLOW_ID} />
            <div className="grid gap-2 sm:grid-cols-2">
              <HonestMeter label="MFA" value={mfaEnabled ? 'enabled' : 'off'} />
              <HonestMeter label="API keys" value={apiKeys.length} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-4 sm:gap-6 border-b border-hairline mb-8 overflow-x-auto">
        {[
          { id: 'profile', label: 'Profile Info', icon: User },
          { id: 'security', label: 'Security & 2FA', icon: Shield },
          { id: 'api-keys', label: 'API Keys & Tokens', icon: Key },
        ].map((tab) => (
          <button
            key={tab.id}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${activeTab === tab.id ? 'border-signal text-signal' : 'border-transparent text-text-muted-v4 hover:text-text-primary-v4'}`}
            onClick={() => setActiveTab(tab.id as any)}
          >
            <tab.icon className="w-4 h-4 inline mr-2" /> {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-ink rounded-lg border border-hairline p-6 md:p-8">
        {toast && (
          <div className={`mb-6 p-4 rounded-lg flex items-center justify-between text-sm ${toast.type === 'success' ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{toast.message}</span>
            </div>
            <button onClick={() => setToast(null)} className="text-text-muted-v4 hover:text-text-primary-v4 text-xs">Dismiss</button>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-text-primary-v4 mb-6">Personal Information</h2>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Display Name</label>
                <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your full name" className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4 focus:border-signal focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Email Address</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input type="email" value={email || 'No email on this account'} readOnly className="w-full min-w-0 bg-ink-surface/50 border border-hairline rounded-md px-4 py-2 text-text-muted-v4 cursor-not-allowed" />
                  <span className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded w-fit ${emailConfirmed ? 'text-green-500 bg-green-500/10' : 'text-amber-400 bg-amber-500/10'}`}>
                    <CheckCircle2 className="w-3 h-3" /> {email ? (emailConfirmed ? 'Confirmed' : 'Not confirmed') : 'No email'}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Phone Number</label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={CONTACT.phone.primary} className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4 focus:border-signal focus:outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Country</label>
                  <input type="text" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="India" className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4 focus:border-signal focus:outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Company Name</label>
                <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Corp" className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4 focus:border-signal focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary-v4 mb-1">GSTIN</label>
                <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="22AAAAA0000A1Z5" maxLength={15} className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4 focus:border-signal focus:outline-none" />
              </div>
                <div className="pt-4 border-t border-hairline flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mt-8">
                <div className="text-xs text-text-muted-v4">Account ID: {user?.id?.slice(0, 12) || 'Loading...'}</div>
                <button onClick={handleSaveProfile} disabled={savingProfile} className="v4-btn-primary flex items-center gap-2 py-2 px-6 disabled:opacity-50">
                  {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Changes
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="max-w-2xl space-y-10">
            <div>
              <h2 className="text-xl font-bold text-text-primary-v4 mb-2 flex items-center gap-2"><Lock className="w-5 h-5" /> Change Password</h2>
              <p className="text-sm text-text-secondary-v4 mb-6">Ensure your account is using a long, random password to stay secure.</p>
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Current Password</label>
                  <input type="password" value={currentPassword} onChange={(e)=>setCurrentPassword(e.target.value)} required autoComplete="current-password" className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-base sm:text-sm text-text-primary-v4" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary-v4 mb-1">New Password</label>
                  <input type="password" value={newPassword} onChange={(e)=>setNewPassword(e.target.value)} required minLength={6} className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary-v4 mb-1">Confirm New Password</label>
                  <input type="password" value={confirmPassword} onChange={(e)=>setConfirmPassword(e.target.value)} required minLength={6} className="w-full bg-ink-surface border border-hairline rounded-md px-4 py-2 text-text-primary-v4" />
                </div>
                <button type="submit" disabled={savingPassword} className="v4-btn-secondary py-2 px-4 text-sm mt-2 disabled:opacity-50 flex items-center gap-2">
                  {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />} Update Password
                </button>
              </form>
            </div>
            <div className="pt-8 border-t border-hairline">
              <h2 className="text-xl font-bold text-text-primary-v4 mb-2 flex items-center gap-2"><Smartphone className="w-5 h-5" /> Two-Factor Authentication</h2>
              <div className="bg-ink-surface p-4 rounded-lg border border-hairline mt-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-text-primary-v4 flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${mfaEnabled ? 'bg-green-500' : 'bg-red-500'}`}></span>
                      {mfaEnabled ? '2FA is enabled' : '2FA is not enabled'}
                    </div>
                    <div className="text-sm text-text-muted-v4 mt-1">
                      Use an authenticator app (Google Authenticator, 1Password, Authy).
                    </div>
                  </div>
                  {!mfaEnabled && !totpUri && (
                    <button
                      type="button"
                      onClick={handleStartTotpEnrollment}
                      disabled={enrollingMfa}
                      className="v4-btn-primary py-2 px-4 text-sm disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {enrollingMfa && <Loader2 className="w-4 h-4 animate-spin" />} Enable TOTP
                    </button>
                  )}
                  {mfaEnabled && (
                    <button
                      type="button"
                      onClick={handleUnenrollTotp}
                      disabled={verifyingMfa}
                      className="v4-btn-secondary py-2 px-4 text-sm disabled:opacity-50"
                    >
                      Disable
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleRegisterPasskey}
                  disabled={enrollingMfa}
                  className="v4-btn-secondary py-2 px-4 text-sm disabled:opacity-50"
                >
                  Add a passkey
                </button>
                {passkeys.length > 0 && (
                  <ul className="space-y-2 text-sm">
                    {passkeys.map((row) => (
                      <li key={row.id} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 break-all">{row.friendly_name || 'Passkey'} · {new Date(row.created_at).toLocaleDateString()}</span>
                        <button type="button" disabled={enrollingMfa} onClick={() => handleDeletePasskey(row.id)} className="text-xs text-red-500">Remove</button>
                      </li>
                    ))}
                  </ul>
                )}

                {totpUri && !mfaEnabled && (
                  <div className="border border-hairline rounded-lg p-4 bg-ink space-y-4">
                    <div className="flex flex-col sm:flex-row gap-6 items-start">
                      <div className="bg-white p-3 rounded-md">
                        <QRCodeSVG value={totpUri} size={160} />
                      </div>
                      <div className="text-sm text-text-secondary-v4 space-y-2 flex-1">
                        <p>Scan this QR with your authenticator app, then enter a code to confirm.</p>
                        {totpSecret && (
                          <p className="font-mono text-xs break-all text-text-muted-v4">
                            Manual secret: {totpSecret}
                          </p>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2 pt-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={6}
                            value={totpCode}
                            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="6-digit code"
                            className="bg-ink-surface border border-hairline rounded-md px-3 py-2 text-text-primary-v4 font-mono tracking-widest"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyTotp}
                            disabled={verifyingMfa || totpCode.length < 6}
                            className="v4-btn-primary py-2 px-4 text-sm disabled:opacity-50 inline-flex items-center gap-2"
                          >
                            {verifyingMfa && <Loader2 className="w-4 h-4 animate-spin" />} Verify &amp; Enable
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'api-keys' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
              <div>
                <h2 className="text-xl font-bold text-text-primary-v4 mb-2">API Keys</h2>
                <p className="text-sm text-text-secondary-v4">
                  Manage your API keys for programmatic access to VaultHost.
                  {API_TOKENS_PLAN?.honesty ? ` ${API_TOKENS_PLAN.honesty}` : ' API keys are shown once at create. Later reads omit the secret.'}
                </p>
              </div>
              <button onClick={handleGenerateApiKey} disabled={generatingKey} className="v4-btn-primary py-2 px-4 text-sm flex items-center gap-2 disabled:opacity-50">
                {generatingKey ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Generate API Key
              </button>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/20 text-amber-500 p-4 rounded-lg flex gap-3 mb-8 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div><strong>Security Warning:</strong> Never share API keys. Treat them like passwords. Do not commit them to version control.</div>
            </div>
            {revealedSecret ? (
              <div className="mb-6 rounded-lg border border-signal/30 bg-signal/10 p-4 text-sm">
                <p className="font-semibold text-text-primary-v4 mb-2">Copy this secret now</p>
                <p className="font-mono break-all text-xs">{revealedSecret}</p>
                <button
                  type="button"
                  onClick={() => handleCopyKey(revealedSecret)}
                  className="mt-3 v4-btn-secondary py-1 px-3 text-xs"
                >
                  Copy secret
                </button>
              </div>
            ) : null}
            {apiKeys.length === 0 ? (
              <div className="p-8 border border-dashed border-hairline rounded-lg text-center bg-ink-surface/50">
                <Key className="w-8 h-8 text-text-muted-v4 mx-auto mb-2 opacity-50" />
                <h3 className="text-sm font-semibold text-text-primary-v4 mb-1">No API keys yet</h3>
                <p className="text-xs text-text-muted-v4 mb-4">Generate your first API key for secure CLI and API access.</p>
                <button onClick={handleGenerateApiKey} disabled={generatingKey} className="v4-btn-primary py-2 px-4 text-xs inline-flex items-center gap-2">
                  <Plus className="w-3.5 h-3.5" /> {generatingKey ? 'Generating...' : 'Generate API Key'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {apiKeys.map((k) => (
                  <div key={k.id} className="p-5 border border-hairline rounded-lg bg-ink-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-text-primary-v4 text-sm">{k.key_prefix || k.id}</span>
                        <span className="text-[10px] uppercase tracking-wider bg-signal/20 text-signal px-2 py-0.5 rounded font-bold">{k.name || 'Production'}</span>
                      </div>
                      <div className="text-xs text-text-muted-v4">Created: {k.created_at ? new Date(k.created_at).toLocaleDateString() : 'Recent'} • Full Access</div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => handleCopyKey(k.key_prefix || k.id)} className="v4-btn-secondary py-1 px-3 text-xs flex items-center gap-1.5"><Copy className="w-3 h-3" /> Copy</button>
                      <button onClick={() => handleRevokeKey(k.id)} className="text-xs text-red-500 hover:text-red-400 px-3 font-medium flex items-center gap-1"><Trash2 className="w-3 h-3" /> Revoke</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
