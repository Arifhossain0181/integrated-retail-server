-- AlterEnum
ALTER TYPE "BranchStatus" ADD VALUE 'ARCHIVED';

-- AlterEnum
ALTER TYPE "OrganizationStatus" ADD VALUE 'ARCHIVED';

-- AlterTable
ALTER TABLE "branches" ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- At most one active default branch per organization. Archived/default-inactive
-- rows are excluded so restoring or re-defaulting a branch stays possible.
CREATE UNIQUE INDEX "branches_one_active_default_per_organization"
  ON "branches" ("organizationId")
  WHERE "isDefault" = true AND "status" = 'ACTIVE';

-- A branch can only be the default while it is active. Archive operations must
-- clear isDefault in the same UPDATE to satisfy this constraint.
ALTER TABLE "branches"
  ADD CONSTRAINT "branches_default_must_be_active"
  CHECK ("isDefault" = false OR "status" = 'ACTIVE');
