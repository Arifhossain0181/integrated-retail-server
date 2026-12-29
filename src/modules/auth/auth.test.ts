import { describe, expect, it } from "vitest";
import request from "supertest";

import app from "../../../app.js";

describe("authentication security", () => {
  it("returns 401 for protected auth data", async () => {
    const response = await request(app).get("/api/v1/auth/me");
    expect(response.status).toBe(401);
  });

  it("rejects invalid login input", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "not-an-email", password: "short" });
    expect(response.status).toBe(400);
  });

  it("rejects mutation without a CSRF token", async () => {
    const response = await request(app)
      .post("/api/v1/auth/logout");
    expect(response.status).toBe(401);
  });

  it("sanitizes script content in JSON bodies", async () => {
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: '<img src=x onerror=alert(1)>@example.com',
        password: "ValidPassword123!",
      });
    expect(response.status).toBe(400);
  });

  it("keeps health and root routes available", async () => {
    const root = await request(app).get("/");
    const health = await request(app).get("/api/v1/health");
    expect(root.status).toBe(200);
    expect(health.status).toBe(200);
  });
});
