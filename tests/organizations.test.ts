import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

import app from "../app.js";
import { prisma } from "../src/common/database/prisma.js";
import { resetDatabase } from "./helpers/db.js";
import { authHeaders, createOrganizationWithAdmin, createUser } from "./helpers/fixtures.js";

const BASE_URL = "/api/v1/organizations";

async function createOrganizationAs(email: string, body: Record<string, unknown>) {
  return request(app).post(BASE_URL).set(authHeaders(email)).send(body);
}

describe("organizations", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("requires authentication to create an organization", async () => {
    const response = await createOrganizationAs("missing@example.test", {
      name: "Acme",
    });
    expect(response.status).toBe(401);
  });

  it("creates an organization and assigns the creator as ADMIN", async () => {
    const user = await createUser({ email: "creator@example.test" });

    const response = await createOrganizationAs("creator@example.test", {
      name: "Acme Traders",
      businessType: "RETAIL",
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.name).toBe("Acme Traders");
    expect(response.body.data.slug).toBe("acme-traders");
    expect(response.body.data.status).toBe("ACTIVE");
    expect(response.body.data.country).toBe("BD");
    expect(response.body.data.defaultCurrency).toBe("BDT");
    expect(response.body.data.timezone).toBe("Asia/Dhaka");

    const membership = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: response.body.data.id, userId: user.id } },
    });
    expect(membership).toBeTruthy();

    const role = await prisma.role.findFirst({
      where: { organizationId: response.body.data.id, code: "ADMIN" },
    });
    expect(role).toBeTruthy();
  });

  it("generates a unique slug from the organization name", async () => {
    const user = await createUser({ email: "slug-creator@example.test" });

    const first = await createOrganizationAs("slug-creator@example.test", {
      name: "Acme Traders",
    });
    expect(first.status).toBe(201);
    expect(first.body.data.slug).toBe("acme-traders");

    const second = await createOrganizationAs("slug-creator@example.test", {
      name: "Acme Traders",
    });
    expect(second.status).toBe(201);
    expect(second.body.data.slug).toBe("acme-traders-2");
  });

  it("rejects unknown fields and invalid input", async () => {
    const user = await createUser({ email: "validator@example.test" });

    const unknownField = await createOrganizationAs("validator@example.test", {
      name: "Acme",
      bogus: true,
    });
    expect(unknownField.status).toBe(400);

    const invalidPhone = await createOrganizationAs("validator@example.test", {
      name: "Acme",
      phone: "not-a-phone",
    });
    expect(invalidPhone.status).toBe(400);

    const invalidTimezone = await createOrganizationAs("validator@example.test", {
      name: "Acme",
      timezone: "Mars/Olympus",
    });
    expect(invalidTimezone.status).toBe(400);
  });

  it("rejects duplicate organization slugs", async () => {
    const owner = await createUser({ email: "owner-dup@example.test" });
    const other = await createUser({ email: "other-dup@example.test" });

    const first = await createOrganizationAs("owner-dup@example.test", {
      name: "Unique Org",
      slug: "unique-org",
    });
    expect(first.status).toBe(201);

    const second = await createOrganizationAs("other-dup@example.test", {
      name: "Duplicate Org",
      slug: "unique-org",
    });
    expect(second.status).toBe(409);
  });

  it("lists only the organizations the authenticated user belongs to", async () => {
    const owner = await createUser({ email: "lister@example.test" });
    const other = await createUser({ email: "lister-other@example.test" });

    const mineA = await createOrganizationWithAdmin(owner, { slug: "org-a" });
    await createOrganizationWithAdmin(owner, { slug: "org-b" });
    await createOrganizationWithAdmin(other, { slug: "org-c" });

    const response = await request(app)
      .get(BASE_URL)
      .set(authHeaders("lister@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.items).toHaveLength(2);
    expect(response.body.data.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });
    expect(
      response.body.data.items.map((item: { id: string }) => item.id)
    ).toEqual(expect.arrayContaining([mineA.organization.id]));
  });

  it("paginates organization lists", async () => {
    const owner = await createUser({ email: "paginator@example.test" });
    await createOrganizationWithAdmin(owner, { slug: "org-a" });
    await createOrganizationWithAdmin(owner, { slug: "org-b" });
    await createOrganizationWithAdmin(owner, { slug: "org-c" });

    const response = await request(app)
      .get(`${BASE_URL}?page=1&limit=2`)
      .set(authHeaders("paginator@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.data.items).toHaveLength(2);
    expect(response.body.data.pagination.total).toBe(3);
    expect(response.body.data.pagination.totalPages).toBe(2);
  });

  it("rejects pagination beyond the maximum limit", async () => {
    const owner = await createUser({ email: "limits@example.test" });
    await createOrganizationWithAdmin(owner, { slug: "org-a" });

    const response = await request(app)
      .get(`${BASE_URL}?limit=101`)
      .set(authHeaders("limits@example.test"));
    expect(response.status).toBe(400);
  });

  it("rejects invalid sort fields", async () => {
    const owner = await createUser({ email: "sorter@example.test" });
    await createOrganizationWithAdmin(owner, { slug: "org-a" });

    const response = await request(app)
      .get(`${BASE_URL}?sort=-bogus`)
      .set(authHeaders("sorter@example.test"));
    expect(response.status).toBe(400);
  });

  it("gets an organization the user belongs to", async () => {
    const owner = await createUser({ email: "getter@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "get-org" });

    const response = await request(app)
      .get(`${BASE_URL}/${organization.id}`)
      .set(authHeaders("getter@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(organization.id);
    expect(response.body.data.roles).toContain("ADMIN");
    expect(response.body.data.branches).toHaveLength(1);
    expect(response.body.data.branches[0]?.code).toBe("MAIN");
    expect(response.body.data.branches[0]?.isDefault).toBe(true);
  });

  it("rejects organization access for non-members", async () => {
    const owner = await createUser({ email: "getter@example.test" });
    const outsider = await createUser({ email: "outsider@example.test" });
    await createOrganizationWithAdmin(outsider, { slug: "outsider-get-org" });
    const other = await createUser({ email: "owner-get@example.test" });
    const { organization } = await createOrganizationWithAdmin(other, { slug: "foreign-org" });

    const response = await request(app)
      .get(`${BASE_URL}/${organization.id}`)
      .set(authHeaders("outsider@example.test"));
    expect(response.status).toBe(404);
  });

  it("rejects invalid organization identifiers", async () => {
    const owner = await createUser({ email: "invalid-id@example.test" });
    await createOrganizationWithAdmin(owner, { slug: "org-a" });

    const response = await request(app)
      .get(`${BASE_URL}/not-a-uuid`)
      .set(authHeaders("invalid-id@example.test"));
    expect(response.status).toBe(400);
  });

  it("updates business settings", async () => {
    const owner = await createUser({ email: "updater@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "update-org" });

    const response = await request(app)
      .patch(`${BASE_URL}/${organization.id}`)
      .set(authHeaders("updater@example.test"))
      .send({ name: "Renamed Org", businessType: "WHOLESALE", phone: "+8801234567890" });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Renamed Org");
    expect(response.body.data.businessType).toBe("WHOLESALE");
    expect(response.body.data.phone).toBe("+8801234567890");
    expect(response.body.data.slug).toBe("update-org");
  });

  it("rejects updates for non-members and archived organizations", async () => {
    const owner = await createUser({ email: "archiver@example.test" });
    const outsider = await createUser({ email: "outsider-updater@example.test" });
    await createOrganizationWithAdmin(outsider, { slug: "outsider-update-org" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "archive-org" });

    const outsiderResponse = await request(app)
      .patch(`${BASE_URL}/${organization.id}`)
      .set(authHeaders("outsider-updater@example.test"))
      .send({ name: "Hacked" });
    expect(outsiderResponse.status).toBe(404);

    const archiveResponse = await request(app)
      .post(`${BASE_URL}/${organization.id}/archive`)
      .set(authHeaders("archiver@example.test"));
    expect(archiveResponse.status).toBe(200);
    expect(archiveResponse.body.data.status).toBe("ARCHIVED");

    const updateResponse = await request(app)
      .patch(`${BASE_URL}/${organization.id}`)
      .set(authHeaders("archiver@example.test"))
      .send({ name: "After Archive" });
    expect(updateResponse.status).toBe(422);

    const duplicateArchive = await request(app)
      .post(`${BASE_URL}/${organization.id}/archive`)
      .set(authHeaders("archiver@example.test"));
    expect(duplicateArchive.status).toBe(409);

    const restoreResponse = await request(app)
      .post(`${BASE_URL}/${organization.id}/restore`)
      .set(authHeaders("archiver@example.test"));
    expect(restoreResponse.status).toBe(200);
    expect(restoreResponse.body.data.status).toBe("ACTIVE");

    const duplicateRestore = await request(app)
      .post(`${BASE_URL}/${organization.id}/restore`)
      .set(authHeaders("archiver@example.test"));
    expect(duplicateRestore.status).toBe(409);
  });

  it("lists organization members", async () => {
    const owner = await createUser({ email: "member-lister@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "members-org" });

    const response = await request(app)
      .get(`${BASE_URL}/${organization.id}/members`)
      .set(authHeaders("member-lister@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]?.user.email).toBe("member-lister@example.test");
    expect(response.body.data[0]?.roles).toContain("ADMIN");
    expect(response.body.data[0]?.branches[0]?.code).toBe("MAIN");
  });
});