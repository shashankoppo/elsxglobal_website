'use client';

import { useEffect } from 'react';
import posthog from 'posthog-js';
// Importing this module initialises PostHog; the root layout (and its PostHogInit) is replaced when this renders.
import '../components/posthog-init';

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    posthog.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#080d16', color: '#e2e8f0', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: '0.75rem' }}>Something went wrong</h1>
          <p style={{ color: '#64748b', marginBottom: '2rem' }}>An unexpected error occurred. Please try again.</p>
          <button onClick={reset} style={{ padding: '0.625rem 1.25rem', borderRadius: 8, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
