export type ErrorCode =
  | "VALIDATION_ERROR"
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL_ERROR"
  | "UNSUPPORTED_MERCHANT"

export type ApiErrorPayload = {
  success: false
  error: {
    code: ErrorCode
    message: string
  }
}

export function makeErrorPayload(code: ErrorCode, message: string): ApiErrorPayload {
  return {
    success: false,
    error: {
      code,
      message,
    },
  }
}
