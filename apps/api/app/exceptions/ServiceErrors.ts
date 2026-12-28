import ApplicationException from "./ApplicationException.js"

export class BadRequestError extends ApplicationException {
  constructor(message: string) {
    super(message, 400, "BAD_REQUEST")
  }
}

export class ConflictError extends ApplicationException {
  constructor(message: string) {
    super(message, 409, "CONFLICT")
  }
}

export class NotFoundError extends ApplicationException {
  constructor(message: string) {
    super(message, 404, "NOT_FOUND")
  }
}

export class InternalServerError extends ApplicationException {
  constructor(message: string) {
    super(message, 500, "INTERNAL_ERROR")
  }
}
