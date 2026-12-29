import type { SessionRecord } from "./auth.types.js";

declare global {
  namespace Express {
    interface Request {
      authSession?: SessionRecord;
    }
  }
}

export {};
