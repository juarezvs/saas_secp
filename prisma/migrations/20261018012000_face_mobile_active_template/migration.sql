-- A concurrently submitted enrollment/approval must never create two current templates.
-- Historical suspended/revoked versions remain intact.
CREATE UNIQUE INDEX "face_template_versions_current_key"
ON "face_template_versions" ("servidorId", "modelVersion")
WHERE "revokedAt" IS NULL AND "status" IN ('PENDING', 'ACTIVE');

ALTER TABLE "face_verification_sessions" ADD COLUMN "actorId" UUID;
