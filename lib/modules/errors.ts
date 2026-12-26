/**
 * Typed domain errors for modules → mapped to RFC 9457-style problem details.
 */

export type DomainErrorCode =
  | 'insufficient_credit'
  | 'tenant_isolation'
  | 'idempotency_conflict'
  | 'idempotency_required'
  | 'spend_cap_exceeded'
  | 'scope_denied'
  | 'reseller_inactive'
  | 'license_expired'
  | 'not_found'
  | 'validation'
  | 'connector_unsupported'
  | 'handler_unregistered'
  | 'unavailable'
  | 'forbidden';

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: DomainErrorCode, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class InsufficientCreditError extends DomainError {
  constructor(message = 'Credit limit would be exceeded', details?: unknown) {
    super('insufficient_credit', message, 402, details);
    this.name = 'InsufficientCreditError';
  }
}

export class TenantIsolationError extends DomainError {
  constructor(message = 'Cross-tenant access denied') {
    super('tenant_isolation', message, 403);
    this.name = 'TenantIsolationError';
  }
}

export class IdempotencyConflictError extends DomainError {
  constructor(message = 'Idempotency-Key was reused with a different payload') {
    super('idempotency_conflict', message, 409);
    this.name = 'IdempotencyConflictError';
  }
}

export class IdempotencyRequiredError extends DomainError {
  constructor(message = 'Idempotency-Key header is required for this mutation') {
    super('idempotency_required', message, 400);
    this.name = 'IdempotencyRequiredError';
  }
}

export class SpendCapExceededError extends DomainError {
  constructor(message = 'API key daily spend cap exceeded') {
    super('spend_cap_exceeded', message, 429);
    this.name = 'SpendCapExceededError';
  }
}

export class ScopeDeniedError extends DomainError {
  constructor(message = 'API key scope does not allow this action') {
    super('scope_denied', message, 403);
    this.name = 'ScopeDeniedError';
  }
}

export function problemFromDomainError(error: DomainError): {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: DomainErrorCode;
  details?: unknown;
} {
  return {
    type: `https://www.elsxglobal.com/problems/${error.code}`,
    title: error.name,
    status: error.status,
    detail: error.message,
    code: error.code,
    details: error.details,
  };
}
