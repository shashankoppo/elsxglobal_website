import { SeverityNumber } from '@opentelemetry/api-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';

/**
 * Dedicated PostHog log exporter (OTLP over HTTP) for server route handlers.
 *
 * Only lines emitted through `logServer` are exported — the app's existing
 * console / logger output is NOT routed here. The logger comes from the
 * LoggerProvider built below (not the global `logs` API), and nothing here
 * waits on the network at boot. A missing token or host never breaks the app:
 * logging becomes a no-op (with a warning outside production).
 */
function createLoggerProvider(): LoggerProvider | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  const missing = !token
    ? 'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN'
    : !host
      ? 'NEXT_PUBLIC_POSTHOG_HOST'
      : null;
  if (missing || !token || !host) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        `${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missing} is configured`
      );
    }
    return null;
  }
  try {
    return new LoggerProvider({
      resource: resourceFromAttributes({ 'service.name': 'elsxglobal-website' }),
      processors: [
        new BatchLogRecordProcessor({
          exporter: new OTLPLogExporter({
            url: `${host.replace(/\/+$/, '')}/i/v1/logs`,
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          }),
        }),
      ],
    });
  } catch {
    return null;
  }
}

const loggerProvider: LoggerProvider | null = createLoggerProvider();
const logger = loggerProvider?.getLogger('elsxglobal-posthog-logs') ?? null;

type LogLevel = 'info' | 'warn' | 'error';

const SEVERITY: Record<LogLevel, SeverityNumber> = {
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

/** Emits one structured log line to PostHog Logs. Never throws. Keep attributes free of secrets and user data. */
export function logServer(
  level: LogLevel,
  body: string,
  attributes?: Record<string, string | number | boolean>
): void {
  if (!logger) return;
  try {
    logger.emit({
      body,
      severityNumber: SEVERITY[level],
      severityText: level.toUpperCase(),
      attributes,
    });
  } catch {
    // logging must never break the request
  }
}

/**
 * Route handlers can be frozen once they respond, so flush before returning.
 * The wait is capped at 2s and errors are swallowed. Not needed at boot.
 */
export async function flushServerLogs(): Promise<void> {
  if (!loggerProvider) return;
  try {
    await Promise.race([
      loggerProvider.forceFlush(),
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch {
    // never fail the request on log delivery
  }
}
