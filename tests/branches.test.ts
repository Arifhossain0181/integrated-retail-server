import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

import app from "../app.js";
import { prisma } from "../src/common/database/prisma.js";
import { resetDatabase } from "./helpers/db.js";
import {
  authHeaders,
  assignBranch,
  assignRole,
  createOrganizationWithAdmin,
  createRole,
  createUser,
} from "./helpers/fixtures.js";

const branchesUrl = (organizationId: string) => `/api/v1/organizations/${organizationId}/branches`;

async function createBranchAs(email: string, organizationId: string, body: Record<string, unknown>) {
  return request(app).post(branchesUrl(organizationId)).set(authHeaders(email)).send(body);
}

describe("branches", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("requires authentication", async () => {
    const owner = await createUser({ email: "branch-auth@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "branch-auth-org" });

    const response = await createBranchAs("branch-auth@example.test", organization.id, {
      name: "Branch One",
      code: "BRANCH-ONE",
    });
    expect(response.status).toBe(401);
  });

  it("creates the first branch as the default branch", async () => {
    const owner = await createUser({ email: "first-default@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "first-default-org" });

    const response = await createBranchAs("first-default@example.test", organization.id, {
      name: "East Branch",
      code: "EAST",
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.name).toBe("East Branch");
    expect(response.body.data.code).toBe("EAST");
    expect(response.body.data.status).toBe("ACTIVE");
    expect(response.body.data.isDefault).toBe(true);
    expect(response.body.data.organizationId).toBe(organization.id);
  });

  it("does not change the default branch when a second branch is created", async () => {
    const owner = await createUser({ email: "second-branch@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "second-branch-org" });

    const first = await createBranchAs("second-branch@example.test", organization.id, {
      name: "East Branch",
      code: "EAST",
    });
    expect(first.body.data.isDefault).toBe(true);

    const second = await createBranchAs("second-branch@example.test", organization.id, {
      name: "West Branch",
      code: "WEST",
    });
    expect(second.status).toBe(201);
    expect(second.body.data.isDefault).toBe(false);

    const refreshed = await prisma.branch.findUnique({ where: { id: first.body.data.id } });
    expect(refreshed?.isDefault).toBe(true);
  });

  it("rejects duplicate branch codes within an organization", async () => {
    const owner = await createUser({ email: "dup-code@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "dup-code-org" });

    await createBranchAs("dup-code@example.test", organization.id, {
      name: "Main Branch",
      code: "DUP",
    });

    const duplicate = await createBranchAs("dup-code@example.test", organization.id, {
      name: "Duplicate",
      code: "DUP",
    });
    expect(duplicate.status).toBe(409);
  });

  it("allows the same branch code in different organizations", async () => {
    const ownerA = await createUser({ email: "code-a@example.test" });
    const ownerB = await createUser({ email: "code-b@example.test" });
    const orgA = await createOrganizationWithAdmin(ownerA, { slug: "code-org-a" });
    const orgB = await createOrganizationWithAdmin(ownerB, { slug: "code-org-b" });

    const response = await createBranchAs("code-b@example.test", orgB.organization.id, {
      name: "Main Branch",
      code: "MAIN",
    });
    expect(response.status).toBe(201);
  });

  it("lists branches with pagination, search, and status filters", async () => {
    const owner = await createUser({ email: "list-branches@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "list-branches-org" });

    await createBranchAs("list-branches@example.test", organization.id, {
      name: "East Branch",
      code: "EAST",
    });
    await createBranchAs("list-branches@example.test", organization.id, {
      name: "West Branch",
      code: "WEST",
    });

    const response = await request(app)
      .get(branchesUrl(organization.id))
      .set(authHeaders("list-branches@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.data.items).toHaveLength(3);
    expect(response.body.data.pagination.total).toBe(3);

    const searchResponse = await request(app)
      .get(`${branchesUrl(organization.id)}?search=east`)
      .set(authHeaders("list-branches@example.test"));
    expect(searchResponse.status).toBe(200);
    expect(searchResponse.body.data.items).toHaveLength(2);
  });

  it("gets a branch", async () => {
    const owner = await createUser({ email: "get-branch@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "get-branch-org" });

    const response = await request(app)
      .get(`${branchesUrl(organization.id)}/${branch.id}`)
      .set(authHeaders("get-branch@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(branch.id);
    expect(response.body.data.code).toBe("MAIN");
    expect(response.body.data.isDefault).toBe(true);
  });

  it("rejects access to branches in other organizations", async () => {
    const ownerA = await createUser({ email: "cross-a@example.test" });
    const ownerB = await createUser({ email: "cross-b@example.test" });
    const orgA = await createOrganizationWithAdmin(ownerA, { slug: "cross-org-a" });
    const orgB = await createOrganizationWithAdmin(ownerB, { slug: "cross-org-b" });

    const response = await request(app)
      .get(`${branchesUrl(orgA.organization.id)}/${orgB.branch.id}`)
      .set(authHeaders("cross-b@example.test"));
    expect(response.status).toBe(404);
  });

  it("updates a branch", async () => {
    const owner = await createUser({ email: "update-branch@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "update-branch-org" });

    const response = await request(app)
      .patch(`${branchesUrl(organization.id)}/${branch.id}`)
      .set(authHeaders("update-branch@example.test"))
      .send({ name: "Renamed Main", code: "MAIN-1" });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Renamed Main");
    expect(response.body.data.code).toBe("MAIN-1");
  });

  it("rejects duplicate codes on update", async () => {
    const owner = await createUser({ email: "update-dup@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "update-dup-org" });

    const first = await createBranchAs("update-dup@example.test", organization.id, {
      name: "First",
      code: "CODE-ONE",
    });
    const second = await createBranchAs("update-dup@example.test", organization.id, {
      name: "Second",
      code: "CODE-TWO",
    });

    const response = await request(app)
      .patch(`${branchesUrl(organization.id)}/${second.body.data.id}`)
      .set(authHeaders("update-dup@example.test"))
      .send({ code: "CODE-ONE" });
    expect(response.status).toBe(409);
  });

  it("rejects updates to archived branches", async () => {
    const owner = await createUser({ email: "archive-update@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "archive-update-org" });

    const archiveResponse = await request(app)
      .post(`${branchesUrl(organization.id)}/${branch.id}/archive`)
      .set(authHeaders("archive-update@example.test"));
    expect(archiveResponse.status).toBe(200);

    const updateResponse = await request(app)
      .patch(`${branchesUrl(organization.id)}/${branch.id}`)
      .set(authHeaders("archive-update@example.test"))
      .send({ name: "Changed" });
    expect(updateResponse.status).toBe(422);
  });

  it("archives and restores a branch", async () => {
    const owner = await createUser({ email: "archive-restore@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "archive-restore-org" });

    const archiveResponse = await request(app)
      .post(`${branchesUrl(organization.id)}/${branch.id}/archive`)
      .set(authHeaders("archive-restore@example.test"));
    expect(archiveResponse.status).toBe(200);
    expect(archiveResponse.body.data.status).toBe("ARCHIVED");

    const duplicateArchive = await request(app)
      .post(`${branchesUrl(organization.id)}/${branch.id}/archive`)
      .set(authHeaders("archive-restore@example.test"));
    expect(duplicateArchive.status).toBe(409);

    const restoreResponse = await request(app)
      .post(`${branchesUrl(organization.id)}/${branch.id}/restore`)
      .set(authHeaders("archive-restore@example.test"));
    expect(restoreResponse.status).toBe(200);
    expect(restoreResponse.body.data.status).toBe("ACTIVE");

    const duplicateRestore = await request(app)
      .post(`${branchesUrl(organization.id)}/${branch.id}/restore`)
      .set(authHeaders("archive-restore@example.test"));
    expect(duplicateRestore.status).toBe(409);
  });

  it("unsets the default flag when archiving the default branch", async () => {
    const owner = await createUser({ email: "default-archive@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "default-archive-org" });

    await createBranchAs("default-archive@example.test", organization.id, {
      name: "Second",
      code: "SECOND",
    });

    await request(app)
      .post(`${branchesUrl(organization.id)}/${branch.id}/archive`)
      .set(authHeaders("default-archive@example.test"));

    const refreshedDefault = await prisma.branch.findUnique({ where: { id: branch.id } });
    expect(refreshedDefault?.isDefault).toBe(false);
    const refreshedSecond = await prisma.branch.findFirst({
      where: { organizationId: organization.id, code: "SECOND" },
    });
    expect(refreshedSecond?.isDefault).toBe(false);
  });

  it("sets a default branch and keeps exactly one active default per organization", async () => {
    const owner = await createUser({ email: "set-default@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "set-default-org" });

    const first = await createBranchAs("set-default@example.test", organization.id, {
      name: "First",
      code: "FIRST",
    });
    const second = await createBranchAs("set-default@example.test", organization.id, {
      name: "Second",
      code: "SECOND",
    });

    const setResponse = await request(app)
      .patch(`${branchesUrl(organization.id)}/${second.body.data.id}/default`)
      .set(authHeaders("set-default@example.test"));
    expect(setResponse.status).toBe(200);
    expect(setResponse.body.data.isDefault).toBe(true);

    const refreshedFirst = await prisma.branch.findUnique({ where: { id: first.body.data.id } });
    expect(refreshedFirst?.isDefault).toBe(false);

    const defaults = await prisma.branch.count({
      where: { organizationId: organization.id, isDefault: true, status: "ACTIVE" },
    });
    expect(defaults).toBe(1);
  });

  it("rejects setting an inactive or archived branch as default", async () => {
    const owner = await createUser({ email: "bad-default@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "bad-default-org" });

    const inactive = await createBranchAs("bad-default@example.test", organization.id, {
      name: "Inactive",
      code: "INACTIVE",
      status: "INACTIVE",
    });

    const setInactive = await request(app)
      .patch(`${branchesUrl(organization.id)}/${inactive.body.data.id}/default`)
      .set(authHeaders("bad-default@example.test"));
    expect(setInactive.status).toBe(422);

    const archiveResponse = await request(app)
      .post(`${branchesUrl(organization.id)}/${inactive.body.data.id}/archive`)
      .set(authHeaders("bad-default@example.test"));
    expect(archiveResponse.status).toBe(200);

    const setArchived = await request(app)
      .patch(`${branchesUrl(organization.id)}/${inactive.body.data.id}/default`)
      .set(authHeaders("bad-default@example.test"));
    expect(setArchived.status).toBe(422);
  });

  it("returns branch statistics", async () => {
    const owner = await createUser({ email: "stats@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "stats-org" });

    await prisma.order.create({
      data: {
        organizationId: organization.id,
        branchId: branch.id,
        orderNumber: "ORD-STATS-1",
        source: "POS",
        status: "DELIVERED",
        grandTotal: 100,
      },
    });
    await prisma.order.create({
      data: {
        organizationId: organization.id,
        branchId: branch.id,
        orderNumber: "ORD-STATS-2",
        source: "POS",
        status: "CANCELLED",
        grandTotal: 50,
      },
    });

    const response = await request(app)
      .get(`${branchesUrl(organization.id)}/${branch.id}/statistics`)
      .set(authHeaders("stats@example.test"));

    expect(response.status).toBe(200);
    expect(response.body.data.branch.id).toBe(branch.id);
    expect(response.body.data.totals.orders).toBe(1);
    expect(response.body.data.totals.revenue).toBe("100.00");
    expect(response.body.data.totals.cancelledOrders).toBe(1);
  });

  it("allows a BRANCH_MANAGER to update an assigned branch but not create one", async () => {
    const owner = await createUser({ email: "bm-owner@example.test" });
    const manager = await createUser({ email: "bm-manager@example.test" });
    const { organization, branch } = await createOrganizationWithAdmin(owner, { slug: "bm-org" });

    const branchB = await prisma.branch.create({
      data: {
        organizationId: organization.id,
        name: "Branch B",
        code: "BRANCH-B",
        status: "ACTIVE",
        isDefault: false,
      },
    });

    const managerRole = await createRole(organization.id, "BRANCH_MANAGER", "Branch Manager");
    const managerMember = await prisma.organizationMember.create({
      data: { organizationId: organization.id, userId: manager.id, status: "ACTIVE" },
    });
    await assignRole(organization.id, managerMember.id, managerRole.id);
    await assignBranch(organization.id, managerMember.id, branchB.id);

    const createResponse = await createBranchAs("bm-manager@example.test", organization.id, {
      name: "Branch C",
      code: "BRANCH-C",
    });
    expect(createResponse.status).toBe(403);

    const assignedUpdate = await request(app)
      .patch(`${branchesUrl(organization.id)}/${branchB.id}`)
      .set(authHeaders("bm-manager@example.test"))
      .send({ name: "Branch B Renamed" });
    expect(assignedUpdate.status).toBe(200);

    const unassignedUpdate = await request(app)
      .patch(`${branchesUrl(organization.id)}/${branch.id}`)
      .set(authHeaders("bm-manager@example.test"))
      .send({ name: "Main Renamed" });
    expect(unassignedUpdate.status).toBe(403);
  });

  it("blocks branch creation under an archived organization", async () => {
    const owner = await createUser({ email: "archived-org-branch@example.test" });
    const { organization } = await createOrganizationWithAdmin(owner, { slug: "archived-org-branch-org" });

    await request(app)
      .post(`/api/v1/organizations/${organization.id}/archive`)
      .set(authHeaders("archived-org-branch@example.test"));

    const response = await createBranchAs("archived-org-branch@example.test", organization.id, {
      name: "New Branch",
      code: "NEW",
    });
    expect(response.status).toBe(422);
  });
});