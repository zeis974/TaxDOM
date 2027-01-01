export type ErrorCode =
  | "VALIDATION_ERROR"
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATES_UNAVAILABLE"
  | "CARRIER_FEE_UNAVAILABLE"
  | "CONFLICT"
  | "INTERNAL_ERROR"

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
