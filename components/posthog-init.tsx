"use client";

import posthog from "posthog-js";

// Next.js 13 has no instrumentation-client file, so PostHog is initialised once
// here, at module scope, when the browser first loads this client component.
// Other code reaches the client with `import posthog from "posthog-js"`.
if (typeof window !== "undefined") {
  // Leave missing tokens unset and the client uninitialised rather than passing an empty key.
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();

  if (token) {
    posthog.init(token, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      // Include the defaults option as required by PostHog
      defaults: "2026-08-30",
      // Enables capturing unhandled exceptions via Error Tracking
      capture_exceptions: true,
      // Turn on debug in development mode
      debug: process.env.NODE_ENV === "development",
    });
  } else if (process.env.NODE_ENV === "development") {
    console.error(
      "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured"
    );
  }
}

export function PostHogInit() {
  return null;
}
