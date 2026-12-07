// GET /health (A20, QR-21): 200 when PostgreSQL answers a query and the mail relay can be reached, 503 otherwise, with
// a one-line JSON body naming each check. It needs no session, and it names no host, address, user or secret.
import type { RequestHandler } from "express";
import { databaseAnswers } from "../db/health.server";
import { relayReachable } from "../mail/relayHealth.server";

export function health(): RequestHandler {
  return async (_req, res, next) => {
    try {
      const [database, mailRelay] = await Promise.all([databaseAnswers(), relayReachable()]);
      const healthy = database && mailRelay;
      res
        .status(healthy ? 200 : 503)
        .set("Cache-Control", "no-store")
        .type("application/json")
        .send(
          JSON.stringify({
            status: healthy ? "healthy" : "unhealthy",
            checks: { database: database ? "ok" : "failing", mailRelay: mailRelay ? "ok" : "failing" },
          }),
        );
    } catch (err) {
      next(err);
    }
  };
}
