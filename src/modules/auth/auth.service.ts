import * as argon2 from "argon2";
import { randomBytes, createHash } from "node:crypto";

import type { AuthenticatedUser, Role, SessionRecord } from "../../common/security/auth.types.js";

interface StoredUser extends AuthenticatedUser {
  passwordHash: string;
}

const users = new Map<string, StoredUser>();
const usersByEmail = new Map<string, string>();
const sessions = new Map<string, SessionRecord>();
const failedAttempts = new Map<string, { count: number; retryAt: number }>();

export const SESSION_COOKIE = "irs_session";
const SESSION_TTL_MS = 30 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

export function fingerprint(req: { ip?: string | undefined; get(name: string): string | undefined }): string {
  const source = `${req.ip ?? "unknown"}|${req.get("user-agent") ?? "unknown"}`;
  return createHash("sha256").update(source).digest("hex");
}

export async function registerUser(input: {
  email: string;
  password: string;
  name: string;
  role: Role;
  organizationId?: string | undefined;
  branchId?: string | undefined;
}): Promise<AuthenticatedUser> {
  const email = input.email.trim().toLowerCase();
  if (usersByEmail.has(email)) throw new Error("Email already registered");

  const id = randomBytes(16).toString("hex");
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 3,
    parallelism: 1,
  });
  const user: StoredUser = {
    id,
    email,
    name: input.name,
    role: input.role,
    organizationId: input.organizationId ?? null,
    branchId: input.branchId ?? null,
    passwordHash,
  };

  users.set(id, user);
  usersByEmail.set(email, id);
  return publicUser(user);
}

export function getFailedAttempts(key: string): { count: number; retryAt: number } | undefined {
  const record = failedAttempts.get(key);
  if (record && record.retryAt <= Date.now()) {
    failedAttempts.delete(key);
    return undefined;
  }
  return record;
}

export function recordFailedAttempt(key: string): number {
  const existing = failedAttempts.get(key);
  const count = existing && existing.retryAt > Date.now() ? existing.count + 1 : 1;
  failedAttempts.set(key, {
    count,
    retryAt: Date.now() + (count >= 5 ? LOCKOUT_MS : 60 * 1000),
  });
  return count;
}

export function clearFailedAttempts(key: string): void {
  failedAttempts.delete(key);
}

export async function authenticate(emailInput: string, password: string): Promise<AuthenticatedUser | null> {
  const user = users.get(usersByEmail.get(emailInput.trim().toLowerCase()) ?? "");
  if (!user) {
    await argon2.verify("$argon2id$v=19$m=19456,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "invalid password").catch(() => undefined);
    return null;
  }

  const valid = await argon2.verify(user.passwordHash, password);
  return valid ? publicUser(user) : null;
}

export function createSession(user: AuthenticatedUser, sessionFingerprint: string): { id: string; record: SessionRecord } {
  const id = randomBytes(32).toString("base64url");
  const record: SessionRecord = {
    user,
    csrfToken: randomBytes(32).toString("base64url"),
    fingerprint: sessionFingerprint,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  sessions.set(id, record);
  return { id, record };
}

export function getSession(id: string | undefined, sessionFingerprint: string): SessionRecord | undefined {
  if (!id) return undefined;
  const session = sessions.get(id);
  if (!session) return undefined;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(id);
    return undefined;
  }
  if (session.fingerprint !== sessionFingerprint) {
    sessions.delete(id);
    return undefined;
  }
  return session;
}

export function rotateSession(id: string | undefined, user: AuthenticatedUser, sessionFingerprint: string): { id: string; record: SessionRecord } {
  if (id) sessions.delete(id);
  return createSession(user, sessionFingerprint);
}

export function destroySession(id: string | undefined): void {
  if (id) sessions.delete(id);
}

export function publicUser(user: StoredUser): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId,
    branchId: user.branchId,
  };
}
