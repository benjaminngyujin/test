import { PulseDataError, PulseDataErrorKind } from '../services/PulseDataError';

function requestKind(status: number): PulseDataErrorKind {
  if (status === 401 || status === 403) return 'access';
  if (status === 408 || status === 429 || (status >= 500 && status <= 599)) return 'temporary';
  return 'unavailable';
}

/** HTTP statuses are interpreted here, not in reader components. */
export function sharePointStatusError(status: number, message: string): PulseDataError {
  return new PulseDataError(requestKind(status), message);
}

/** Distinguish a rejected transport from a permission error that contains an HTTP status. */
export function sharePointTransportError(error: unknown): PulseDataError {
  if (error instanceof PulseDataError) return error;
  const detail = error as { status?: unknown; statusCode?: unknown } | undefined;
  const status = typeof detail?.status === 'number' ? detail.status : detail?.statusCode;
  const message = error instanceof Error ? error.message : 'An unexpected list request error occurred.';
  if (typeof status === 'number') return sharePointStatusError(status, message);
  return new PulseDataError(error instanceof TypeError ? 'temporary' : 'unavailable', message);
}
