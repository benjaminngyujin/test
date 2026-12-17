/** A service-level failure. The view can react to its kind without knowing the data provider. */
export type PulseDataErrorKind = 'temporary' | 'access' | 'configuration' | 'unavailable';

export class PulseDataError extends Error {
  public constructor(public readonly kind: PulseDataErrorKind, message: string) {
    super(message);
    Object.setPrototypeOf(this, PulseDataError.prototype);
    this.name = 'PulseDataError';
  }
}
