export class ComplaintValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ComplaintValidationError';
    Object.setPrototypeOf(this, ComplaintValidationError.prototype);
  }
}
