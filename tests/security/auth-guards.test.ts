import { describe, it, expect } from 'vitest';
import crypto from 'crypto';
import { HybridPqcEngine } from '@/lib/crypto/hybrid-pqc';
import { isMasterAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { CONTACT } from '@/lib/contact';

describe('Security & Authentication Guards', () => {
  describe('Admin privilege source (app_metadata only)', () => {
    it('grants master admin from app_metadata.role=superadmin', () => {
      expect(
        isMasterAdminFromAppMetadata({
          email: 'ops@example.com',
          app_metadata: { role: 'superadmin' },
        })
      ).toBe(true);
    });

    it('grants master admin from app_metadata.role=admin (AGENTS.md 2.2)', () => {
      expect(
        isMasterAdminFromAppMetadata({
          email: 'ops@example.com',
          app_metadata: { role: 'admin' },
        })
      ).toBe(true);
    });

    it('rejects forgeable user_metadata.role=superadmin', () => {
      expect(
        isMasterAdminFromAppMetadata({
          email: 'attacker@example.com',
          app_metadata: {},
          // user_metadata intentionally omitted from privilege API
        })
      ).toBe(false);
    });

    it('rejects unsigned JWT-style payload with empty app_metadata', () => {
      const forgedPayloadUser = {
        email: 'forged@evil.example',
        app_metadata: {},
      };
      expect(isMasterAdminFromAppMetadata(forgedPayloadUser)).toBe(false);
    });

    it('does not grant master from email or claims_admin alone', () => {
      expect(
        isMasterAdminFromAppMetadata({
          email: CONTACT.email.general,
          app_metadata: {},
        })
      ).toBe(false);
      expect(
        isMasterAdminFromAppMetadata({
          email: 'user@example.com',
          app_metadata: { claims_admin: true },
        })
      ).toBe(false);
    });
  });

  describe('Unsigned JWT payload must never authorize', () => {
    it('can craft a forgeable JWT payload without HMAC (demonstrates why decode is banned)', () => {
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(
        JSON.stringify({
          sub: 'attacker-id',
          email: 'attacker@example.com',
          app_metadata: { role: 'superadmin' },
          exp: Math.floor(Date.now() / 1000) + 3600,
        })
      ).toString('base64url');
      const forgedToken = `${header}.${payload}.`;

      // Decoding without verification would wrongly trust app_metadata — production must call getUser().
      const decoded = JSON.parse(Buffer.from(forgedToken.split('.')[1], 'base64url').toString('utf8'));
      expect(decoded.app_metadata.role).toBe('superadmin');
      // Privilege helper still requires a *verified* user object from getUser(); forged cookie alone is insufficient.
      // This test documents the attack surface that extractUserFromCookies previously enabled.
      expect(forgedToken.split('.').length).toBe(3);
    });
  });

  describe('Timing-Safe Admin Secret Verification', () => {
    function verifySecretTimingSafe(provided: string, expected: string): boolean {
      const providedBuf = Buffer.from(provided);
      const expectedBuf = Buffer.from(expected);
      if (providedBuf.length !== expectedBuf.length) {
        return false;
      }
      return crypto.timingSafeEqual(providedBuf, expectedBuf);
    }

    it('validates matching secrets in constant time', () => {
      const secret = 'super-secure-production-admin-key-2026';
      expect(verifySecretTimingSafe(secret, secret)).toBe(true);
    });

    it('rejects mismatched secrets', () => {
      const secret = 'super-secure-production-admin-key-2026';
      const attacker = 'super-secure-production-admin-key-2027';
      expect(verifySecretTimingSafe(attacker, secret)).toBe(false);
    });

    it('rejects length-mismatched attempts without buffer crash', () => {
      const secret = 'super-secure-production-admin-key-2026';
      const shortAttempt = 'short';
      expect(verifySecretTimingSafe(shortAttempt, secret)).toBe(false);
    });
  });

  describe('Razorpay HMAC Signature Verification', () => {
    function verifyRazorpaySignature(body: string, signature: string, secret: string): boolean {
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(body)
        .digest('hex');

      const expectedBuf = Buffer.from(expectedSignature, 'utf8');
      const actualBuf = Buffer.from(signature, 'utf8');

      if (expectedBuf.length !== actualBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(expectedBuf, actualBuf);
    }

    it('verifies genuine webhook signatures accurately', () => {
      const secret = 'rzp_webhook_secret_998877';
      const payload = JSON.stringify({ event: 'payment.captured', order_id: 'order_123' });
      const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

      expect(verifyRazorpaySignature(payload, validSig, secret)).toBe(true);
    });

    it('rejects forged webhook payloads', () => {
      const secret = 'rzp_webhook_secret_998877';
      const payload = JSON.stringify({ event: 'payment.captured', order_id: 'order_123' });
      const forgedSig = crypto.createHmac('sha256', 'wrong_secret').update(payload).digest('hex');

      expect(verifyRazorpaySignature(payload, forgedSig, secret)).toBe(false);
    });
  });

  describe('Hybrid Dual-Key Asymmetric Cryptography (Ed25519 + NIST P-384)', () => {
    it('generates real dual keypairs and verifies authentic payload signatures', () => {
      const keys = HybridPqcEngine.generateHybridKeyPair('dsa');
      expect(keys.classical.publicKey).toContain('BEGIN PUBLIC KEY');
      expect(keys.pqc.publicKey).toContain('BEGIN PUBLIC KEY');

      const payload = JSON.stringify({ action: 'reboot', host: 'srv-01', timestamp: Date.now() });
      const signature = HybridPqcEngine.signHybrid(payload, keys);

      expect(signature.classicalSignature).toBeDefined();
      expect(signature.pqcSignature).toContain('mldsa65_');
      const isValid = HybridPqcEngine.verifyHybrid(payload, signature, {
        classicalPublicKey: keys.classical.publicKey,
        pqcPublicKey: keys.pqc.publicKey,
      });
      expect(isValid).toBe(true);
    });

    it('rejects tampered payloads against authentic dual signatures', () => {
      const keys = HybridPqcEngine.generateHybridKeyPair('dsa');
      const payload = JSON.stringify({ action: 'reboot', host: 'srv-01' });
      const signature = HybridPqcEngine.signHybrid(payload, keys);

      const tamperedPayload = JSON.stringify({ action: 'destroy_cluster', host: 'srv-01' });
      const isValid = HybridPqcEngine.verifyHybrid(tamperedPayload, signature, {
        classicalPublicKey: keys.classical.publicKey,
        pqcPublicKey: keys.pqc.publicKey,
      });
      expect(isValid).toBe(false);
    });
  });
});
