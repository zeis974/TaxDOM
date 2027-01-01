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

/** The product is known, but RITA lacks one of its rates in the territory. */
export class RatesUnavailableError extends ApplicationException {
  constructor(message = "Les taux de ce produit ne sont pas disponibles pour ce DOM") {
    super(message, 404, "RATES_UNAVAILABLE")
  }
}

/** The carrier has no fee for this parcel: its flow is missing or unfinished. */
export class CarrierFeeUnavailableError extends ApplicationException {
  constructor(message: string) {
    super(message, 404, "CARRIER_FEE_UNAVAILABLE")
  }
}

export class InternalServerError extends ApplicationException {
  constructor(message: string) {
    super(message, 500, "INTERNAL_ERROR")
  }
}
