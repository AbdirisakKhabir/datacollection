/** Errors thrown by services/authorize and turned into JSON by the route wrapper. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: Record<string, string[]>,
    /** Extra fields merged into the JSON body (e.g. validation issues). */
    public extra?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = "Please log in.") {
    super(401, message);
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = "You do not have permission to do this.", extra?: Record<string, unknown>) {
    super(403, message, undefined, extra);
  }
}

export class NotFoundError extends HttpError {
  constructor(message = "Not found.") {
    super(404, message);
  }
}

export class ConflictError extends HttpError {
  constructor(message: string, extra?: Record<string, unknown>) {
    super(409, message, undefined, extra);
  }
}

export class ValidationError extends HttpError {
  constructor(errors: Record<string, string[]>, message = "Validation failed") {
    super(422, message, errors);
  }
}

export class TooManyRequestsError extends HttpError {
  constructor(message = "Too many requests. Please wait a minute and try again.") {
    super(429, message);
  }
}
