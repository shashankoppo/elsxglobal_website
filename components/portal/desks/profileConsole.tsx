'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { ConsoleBtn, ConsoleEmpty, ConsoleTabs } from '@/components/console/ConsoleKit';
import { HonestMeter, ProviderStatusBanner } from '@/components/portal/ProviderStatusBanner';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';
import { apiErrorMessage } from '@/lib/portal/desk-contract';
import { useDeskSync } from '@/hooks/use-desk-sync';
import { createClient } from '@/lib/supabase/client';

const KIND = 'profile';
const inputClass = 'h-8 rounded border border-hairline bg-background px-2 text-sm';

type Profile = { display_name: string; phone: string; country: string; company: string; gstin: string };
type KeyRow = { id: string; name?: string; key_prefix?: string; last_used_at?: string | null };
type PasskeyRow = { id: string; friendly_name?: string; created_at: string };

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function ProfileConsole({ leaf }: { leaf?: string }) {
  const service = catalogServiceById(KIND);
  const leaves = service ? leavesForService(service) : [];
  const activeLeaf = leaf || 'overview';
  const [profile, setProfile] = useState<Profile>({ display_name: '', phone: '', country: '', company: '', gstin: '' });
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const [aal, setAal] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [passkeys, setPasskeys] = useState<PasskeyRow[]>([]);
  const [passkeyNote, setPasskeyNote] = useState('Passkeys are listed only when the auth service returns them.');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const loadedOnce = useRef(false);
  const loadInFlight = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (loadInFlight.current && quiet) return;
    loadInFlight.current = true;
    if (!quiet || !loadedOnce.current) setLoading(true);
    const supabase = createClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      setConnected(false);
      setError('Sign in to load profile, MFA, and password controls.');
      loadInFlight.current = false;
      setLoading(false);
      return;
    }
    setEmail(authData.user.email || '');
    setUserId(authData.user.id);
    setEmailConfirmed(Boolean(authData.user.email_confirmed_at));

    try {
      const aalRes = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      setAal(`${aalRes.data?.currentLevel || 'unknown'} → ${aalRes.data?.nextLevel || 'unknown'}`);
    } catch {
      setAal('');
    }

    try {
      const { data: factorsData, error: factorError } = await supabase.auth.mfa.listFactors();
      if (factorError) throw factorError;
      const verifiedTotp = factorsData?.totp?.find((factor) => factor.status === 'verified');
      setMfaEnabled(Boolean(verifiedTotp));
      setMfaFactorId(verifiedTotp?.id ?? null);
    } catch (err) {
      setMfaEnabled(false);
      setMfaFactorId(null);
      setError(err instanceof Error ? err.message : 'Authenticator factors could not be listed.');
    }

    try {
      const listed = await supabase.auth.passkey.list();
      if (!listed.error && Array.isArray(listed.data)) {
        setPasskeys(listed.data);
        setPasskeyNote(listed.data.length === 0 ? 'No passkeys are stored on this account.' : 'Passkeys listed from the auth service.');
      } else {
        setPasskeys([]);
        setPasskeyNote(listed.error?.message || 'Passkeys were not listed. The auth service may have passkeys off.');
      }
    } catch {
      setPasskeys([]);
      setPasskeyNote('Passkeys were not listed. The auth service may have passkeys off.');
    }

    const res = await fetch('/api/portal/profile', { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (res.ok) {
      const row = json?.data?.profile || {};
      setConnected(true);
      setProfile({
        display_name: text(row.display_name),
        phone: text(row.phone),
        country: text(row.country),
        company: text(row.company),
        gstin: text(row.gstin),
      });
    } else {
      setConnected(false);
      setError(apiErrorMessage(json, 'Profile could not be loaded.'));
    }
    try {
      const keysRes = await fetch('/api/portal/api-keys', { cache: 'no-store' });
      const keysJson = await keysRes.json().catch(() => null);
      setKeys(keysRes.ok && Array.isArray(keysJson?.data?.keys) ? keysJson.data.keys : []);
      loadedOnce.current = true;
    } finally {
      loadInFlight.current = false;
      setLoading(false);
    }
  }, []);

  const { live } = useDeskSync({ path: '/portal/profile', onRemoteChange: () => void load(true) });

  useEffect(() => {
    void load();
  }, [load]);

  if (!service) return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  if (leaf && !leaves.some((item) => item.id === leaf) && !['records', 'events', 'settings'].includes(leaf)) {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on this desk." />;
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    const res = await fetch('/api/portal/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(apiErrorMessage(json, 'The profile was not saved.'));
      return;
    }
    setError(null);
    setNotice('Profile saved.');
    await load();
  }

  async function startTotp() {
    setBusy(true);
    setNotice(null);
    try {
      const supabase = createClient();
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'VaultHost Authenticator',
      });
      if (enrollError) throw enrollError;
      setMfaFactorId(data.id);
      setTotpUri(data.totp.uri);
      setTotpSecret(data.totp.secret);
      setNotice('Scan the QR code, then enter a 6-digit code to verify.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start TOTP enrollment. MFA must be enabled on the auth service.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyTotp() {
    if (!mfaFactorId || totpCode.trim().length < 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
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
      setNotice('Two-factor authentication is now enabled.');
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid TOTP code. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function disableTotp() {
    if (!mfaFactorId) return;
    if (disableCode.trim().length < 6) {
      setError('Enter a current authenticator code before disabling TOTP.');
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const challenge = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (challenge.error) throw challenge.error;
      const verified = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.data.id,
        code: disableCode.trim(),
      });
      if (verified.error) throw verified.error;
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: mfaFactorId });
      if (unenrollError) throw unenrollError;
      setMfaEnabled(false);
      setMfaFactorId(null);
      setDisableCode('');
      setNotice('Two-factor authentication disabled.');
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable TOTP.');
    } finally {
      setBusy(false);
    }
  }

  async function registerPasskey() {
    setBusy(true);
    try {
      const supabase = createClient();
      const { error: passkeyError } = await supabase.auth.registerPasskey();
      if (passkeyError) throw passkeyError;
      setNotice('Passkey saved on this account. You can use it on the sign-in page.');
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey registration was refused. The auth service must allow passkeys for this site.');
    } finally {
      setBusy(false);
    }
  }

  async function deletePasskey(passkeyId: string) {
    setBusy(true);
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase.auth.passkey.delete({ passkeyId });
      if (deleteError) throw deleteError;
      setNotice('Passkey removed from this account.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That passkey could not be removed.');
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (!email) {
      setError('This login has no email, so the password cannot be changed here.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const reauth = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (reauth.error) throw new Error('Current password is incorrect.');
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Profile & security"
        description="Account profile, authenticator TOTP, and password stay on the signed-in user. Enterprise SSO is not attached."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { href: '/portal/profile', label: 'Profile' },
        ]}
        actions={<ConsoleBtn onClick={() => void load()} disabled={loading}>Refresh</ConsoleBtn>}
      />
      <ConsoleTabs items={leaves.map((item) => ({ href: item.href, label: item.label, active: item.id === activeLeaf }))} />
      <ProviderStatusBanner
        connected={connected}
        provider="Profile store"
        detail={connected ? 'Profile fields load from the account profile API. MFA uses GoTrue TOTP.' : 'Profile API is unavailable. The desk shows the profile API error.'}
      />
      <div className="grid gap-2 sm:grid-cols-4">
        <HonestMeter label="Display name" value={loading ? null : profile.display_name || null} />
        <HonestMeter label="MFA" value={loading ? null : mfaEnabled ? 'enabled' : 'off'} />
        <HonestMeter label="API keys" value={loading ? null : keys.length} />
        <HonestMeter label="Live sync" value={live ? 'connected' : 'reconnecting'} />
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {notice ? <p className="text-sm text-good">{notice}</p> : null}
      {loading ? <p className="text-sm text-text-muted-v4">Loading profile and security…</p> : null}

      {activeLeaf === 'overview' && !loading ? (
        <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
          <p className="text-sm">
            Signed in as {email || 'unknown'}
            {emailConfirmed ? ' · email confirmed' : ' · email not confirmed'}
            {userId ? ` · user ${userId}` : ''}
          </p>
          <p className="text-sm">Display name: {profile.display_name || 'not set'}</p>
          <p className="text-sm">Authenticator TOTP: {mfaEnabled ? 'enabled' : 'off'}</p>
          <p className="text-sm">
            Edit profile fields on{' '}
            <Link href="/portal/profile/details" className="underline">
              details
            </Link>
            . Enroll TOTP, passkeys, and password on{' '}
            <Link href="/portal/profile/security" className="underline">
              security
            </Link>
            .
          </p>
        </div>
      ) : null}

      {(activeLeaf === 'records' || activeLeaf === 'details') && !loading ? (
        <div className="max-w-lg space-y-2 rounded border border-hairline p-3">
          <p className="text-sm">
            Signed in as {email || 'unknown'}
            {emailConfirmed ? ' · email confirmed' : ' · email not confirmed'}
            {userId ? ` · user ${userId}` : ''}
          </p>
          {(
            [
              ['display_name', 'Display name'],
              ['phone', 'Phone'],
              ['country', 'Country'],
              ['company', 'Company'],
              ['gstin', 'GSTIN'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="grid gap-1 text-xs text-text-muted-v4">
              {label}
              <input
                className={inputClass}
                value={profile[key]}
                onChange={(event) => setProfile((prev) => ({ ...prev, [key]: key === 'gstin' ? event.target.value.toUpperCase() : event.target.value }))}
              />
            </label>
          ))}
          <ConsoleBtn variant="primary" disabled={busy} onClick={() => void save()}>
            Save profile
          </ConsoleBtn>
        </div>
      ) : null}

      {(activeLeaf === 'events' || activeLeaf === 'keys') && !loading ? (
        keys.length === 0 ? (
          <ConsoleEmpty
            title="No API keys"
            hint="Key prefixes appear here after a key is created. Secrets are omitted. Manage keys on the API tokens desk."
            action={<Link href="/portal/account/api-tokens" className="text-sm underline">Open API tokens</Link>}
          />
        ) : (
          <div className="overflow-x-auto rounded border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-text-muted-v4">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Prefix</th>
                  <th className="p-2">Last used</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((row) => (
                  <tr key={row.id} className="border-t border-hairline">
                    <td className="p-2">{row.name || 'API key'}</td>
                    <td className="p-2 font-mono text-xs">{row.key_prefix || '—'}</td>
                    <td className="p-2">{row.last_used_at || 'never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {(activeLeaf === 'settings' || activeLeaf === 'security') && !loading ? (
        <div className="space-y-4">
          <section className="space-y-3 rounded border border-hairline p-4">
            <h2 className="text-sm font-semibold">Authenticator TOTP</h2>
            <p className="text-xs text-text-muted-v4">
              Assurance level {aal || 'unavailable'}. TOTP uses an authenticator app. Hardware-key fleets and enterprise SSO are not attached.
            </p>
            <p className="text-sm">{mfaEnabled ? '2FA is enabled' : '2FA is not enabled'}</p>
            {!mfaEnabled && !totpUri ? (
              <ConsoleBtn variant="primary" disabled={busy} onClick={() => void startTotp()}>
                Enable TOTP
              </ConsoleBtn>
            ) : null}
            {totpUri && !mfaEnabled ? (
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="w-fit rounded bg-white p-3">
                  <QRCodeSVG value={totpUri} size={160} />
                </div>
                <div className="space-y-2 text-sm">
                  <p>Scan this QR with your authenticator app, then enter a code to confirm.</p>
                  {totpSecret ? <p className="font-mono text-xs break-all">Manual secret: {totpSecret}</p> : null}
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={totpCode}
                    onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit code"
                  />
                  <ConsoleBtn variant="primary" disabled={busy || totpCode.length < 6} onClick={() => void verifyTotp()}>
                    Verify and enable
                  </ConsoleBtn>
                </div>
              </div>
            ) : null}
            {mfaEnabled ? (
              <div className="flex flex-wrap gap-2">
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={disableCode}
                  onChange={(event) => setDisableCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Current code to disable"
                />
                <ConsoleBtn variant="danger" disabled={busy} onClick={() => void disableTotp()}>
                  Disable TOTP
                </ConsoleBtn>
              </div>
            ) : null}
          </section>

          <section className="space-y-3 rounded border border-hairline p-4">
            <h2 className="text-sm font-semibold">Passkeys</h2>
            <p className="text-xs text-text-muted-v4">{passkeyNote}</p>
            <ConsoleBtn disabled={busy} onClick={() => void registerPasskey()}>
              Add a passkey
            </ConsoleBtn>
            {passkeys.length === 0 ? (
              <ConsoleEmpty title="No passkeys" hint="Empty stays empty until a passkey is registered and listed by the auth service." />
            ) : (
              <ul className="space-y-2 text-sm">
                {passkeys.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 rounded border border-hairline px-3 py-2">
                    <span className="min-w-0 break-all">
                      {row.friendly_name || 'Passkey'} · {row.created_at ? new Date(row.created_at).toLocaleDateString() : 'unknown date'}
                    </span>
                    <ConsoleBtn variant="danger" disabled={busy} onClick={() => void deletePasskey(row.id)}>
                      Remove
                    </ConsoleBtn>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <form className="max-w-lg space-y-2 rounded border border-hairline p-4" onSubmit={(event) => void changePassword(event)}>
            <h2 className="text-sm font-semibold">Change password</h2>
            <input className={inputClass} type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Current password" required />
            <input className={inputClass} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="New password" required minLength={6} />
            <input className={inputClass} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Confirm new password" required minLength={6} />
            <ConsoleBtn variant="primary" type="submit" disabled={busy}>
              Update password
            </ConsoleBtn>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export default ProfileConsole;
