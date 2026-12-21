export class AppError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function assert(condition: unknown, message: string, status = 400, code = "BAD_REQUEST"): asserts condition {
  if (!condition) throw new AppError(message, status, code);
}

export function notFound(message = "Not found"): never {
  throw new AppError(message, 404, "NOT_FOUND");
}

export function forbidden(message = "Forbidden"): never {
  throw new AppError(message, 403, "FORBIDDEN");
}

export function unauthorized(message = "Unauthorized"): never {
  throw new AppError(message, 401, "UNAUTHORIZED");
}

export function actionError(err: unknown) {
  if (err instanceof AppError) return { ok: false as const, error: err.message, code: err.code };
  console.error(err);
  return { ok: false as const, error: "Something went wrong", code: "INTERNAL_ERROR" };
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; code: string };

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}
