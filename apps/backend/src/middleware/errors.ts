import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found", requestId: res.locals.requestId } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) { next(err); return; }
  const status = err?.type === "entity.parse.failed" ? 400 : err?.type === "entity.too.large" ? 413 : 500;
  if (status === 500) console.error(JSON.stringify({ level: "error", event: "request_failed", requestId: res.locals.requestId }));
  const code = status === 400 ? "INVALID_JSON" : status === 413 ? "PAYLOAD_TOO_LARGE" : "INTERNAL_ERROR";
  const message = status === 400 ? "Request body is not valid JSON" : status === 413 ? "Request body is too large" : "Unexpected server error";
  res.status(status).json({ error: { code, message, requestId: res.locals.requestId } });
};
