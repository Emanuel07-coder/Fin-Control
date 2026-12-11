export class AppError extends Error {
  public statusCode: number;
  /** Código estável para o frontend reagir (ex.: MFA_REQUIRED, EMAIL_NOT_VERIFIED). */
  public code?: string;
  /** Detalhes seguros extras mesclados na resposta (ex.: retryAfterSeconds). */
  public details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: number = 400,
    code?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
