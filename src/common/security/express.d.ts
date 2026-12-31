import type { SessionRecord } from "./auth.types.js";
import type { MembershipContext, Principal } from "./principal.types.js";

declare global {
  namespace Express {
    interface Request {
      authSession?: SessionRecord;
      validated?: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
      principal?: Principal;
      membership?: MembershipContext;
    }
  }
}

export {};