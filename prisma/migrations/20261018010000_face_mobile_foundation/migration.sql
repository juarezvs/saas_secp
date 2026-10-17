-- CreateTable
CREATE TABLE "face_mobile_policies" (
    "id" UUID NOT NULL,
    "orgaoId" UUID NOT NULL,
    "unidadeId" UUID,
    "servidorId" UUID,
    "modality" VARCHAR(40) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "authorizationReference" VARCHAR(500) NOT NULL,
    "legalBasisReference" VARCHAR(500) NOT NULL,
    "homologationReference" VARCHAR(500) NOT NULL,
    "modelVersion" VARCHAR(150) NOT NULL,
    "padVersion" VARCHAR(150) NOT NULL,
    "maxAccuracyM" DOUBLE PRECISION NOT NULL,
    "maxSyncHours" INTEGER NOT NULL DEFAULT 12,
    "maxDevices" INTEGER NOT NULL DEFAULT 1,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "face_mobile_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_mobile_devices" (
    "id" UUID NOT NULL,
    "servidorId" UUID NOT NULL,
    "orgaoId" UUID NOT NULL,
    "unidadeId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "platform" VARCHAR(20) NOT NULL,
    "publicKey" TEXT NOT NULL,
    "keyHash" VARCHAR(64) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "approvedBy" UUID,
    "approvedUntil" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "face_mobile_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_mobile_sessions" (
    "id" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "accessHash" VARCHAR(64) NOT NULL,
    "refreshHash" VARCHAR(64) NOT NULL,
    "previousRefreshHash" VARCHAR(64),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "refreshExpiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "anchorBootId" VARCHAR(100) NOT NULL,
    "anchorElapsedMs" BIGINT NOT NULL,
    "anchorAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "face_mobile_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_mobile_geofences" (
    "id" UUID NOT NULL,
    "areaId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "orgaoId" UUID NOT NULL,
    "unidadeId" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "geometry" JSONB NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "face_mobile_geofences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_verification_sessions" (
    "id" UUID NOT NULL,
    "policyId" UUID NOT NULL,
    "servidorId" UUID NOT NULL,
    "deviceId" UUID,
    "nonceHash" VARCHAR(64) NOT NULL,
    "state" VARCHAR(25) NOT NULL DEFAULT 'PENDING',
    "modelVersion" VARCHAR(150) NOT NULL,
    "padVersion" VARCHAR(150) NOT NULL,
    "captureHash" VARCHAR(64),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "marcacaoId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "face_verification_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_mobile_events" (
    "id" UUID NOT NULL,
    "deviceId" UUID NOT NULL,
    "policyId" UUID NOT NULL,
    "geofenceId" UUID NOT NULL,
    "verificationId" UUID NOT NULL,
    "payloadHash" VARCHAR(64) NOT NULL,
    "envelope" JSONB NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" VARCHAR(25) NOT NULL DEFAULT 'RECEIVED',
    "reason" VARCHAR(150),
    "marcacaoId" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "face_mobile_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_template_versions" (
    "id" UUID NOT NULL,
    "servidorId" UUID NOT NULL,
    "modelVersion" VARCHAR(150) NOT NULL,
    "padVersion" VARCHAR(150) NOT NULL,
    "status" VARCHAR(25) NOT NULL DEFAULT 'PENDING',
    "ciphertext" TEXT NOT NULL,
    "iv" VARCHAR(64) NOT NULL,
    "tag" VARCHAR(64) NOT NULL,
    "templateHash" VARCHAR(128) NOT NULL,
    "createdBy" UUID NOT NULL,
    "approvedBy" UUID,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "face_template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "face_mobile_policies_orgaoId_modality_enabled_validFrom_val_idx" ON "face_mobile_policies"("orgaoId", "modality", "enabled", "validFrom", "validUntil");

-- CreateIndex
CREATE UNIQUE INDEX "face_mobile_devices_keyHash_key" ON "face_mobile_devices"("keyHash");

-- CreateIndex
CREATE INDEX "face_mobile_devices_orgaoId_status_idx" ON "face_mobile_devices"("orgaoId", "status");

-- CreateIndex
CREATE INDEX "face_mobile_devices_servidorId_status_idx" ON "face_mobile_devices"("servidorId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "face_mobile_sessions_accessHash_key" ON "face_mobile_sessions"("accessHash");

-- CreateIndex
CREATE UNIQUE INDEX "face_mobile_sessions_refreshHash_key" ON "face_mobile_sessions"("refreshHash");

-- CreateIndex
CREATE INDEX "face_mobile_sessions_deviceId_revokedAt_idx" ON "face_mobile_sessions"("deviceId", "revokedAt");

-- CreateIndex
CREATE INDEX "face_mobile_sessions_previousRefreshHash_idx" ON "face_mobile_sessions"("previousRefreshHash");

-- CreateIndex
CREATE INDEX "face_mobile_geofences_orgaoId_unidadeId_enabled_validFrom_v_idx" ON "face_mobile_geofences"("orgaoId", "unidadeId", "enabled", "validFrom", "validUntil");

-- CreateIndex
CREATE UNIQUE INDEX "face_mobile_geofences_areaId_version_key" ON "face_mobile_geofences"("areaId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "face_verification_sessions_captureHash_key" ON "face_verification_sessions"("captureHash");

-- CreateIndex
CREATE INDEX "face_verification_sessions_servidorId_state_expiresAt_idx" ON "face_verification_sessions"("servidorId", "state", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "face_mobile_events_verificationId_key" ON "face_mobile_events"("verificationId");

-- CreateIndex
CREATE INDEX "face_mobile_events_deviceId_receivedAt_idx" ON "face_mobile_events"("deviceId", "receivedAt");

-- CreateIndex
CREATE INDEX "face_mobile_events_state_receivedAt_idx" ON "face_mobile_events"("state", "receivedAt");

-- CreateIndex
CREATE INDEX "face_template_versions_servidorId_modelVersion_status_idx" ON "face_template_versions"("servidorId", "modelVersion", "status");

-- AddForeignKey
ALTER TABLE "face_mobile_policies" ADD CONSTRAINT "face_mobile_policies_orgaoId_fkey" FOREIGN KEY ("orgaoId") REFERENCES "orgaos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_policies" ADD CONSTRAINT "face_mobile_policies_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "unidades_organizacionais"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_policies" ADD CONSTRAINT "face_mobile_policies_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_devices" ADD CONSTRAINT "face_mobile_devices_orgaoId_fkey" FOREIGN KEY ("orgaoId") REFERENCES "orgaos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_devices" ADD CONSTRAINT "face_mobile_devices_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "unidades_organizacionais"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_devices" ADD CONSTRAINT "face_mobile_devices_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_sessions" ADD CONSTRAINT "face_mobile_sessions_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "face_mobile_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_geofences" ADD CONSTRAINT "face_mobile_geofences_orgaoId_fkey" FOREIGN KEY ("orgaoId") REFERENCES "orgaos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_geofences" ADD CONSTRAINT "face_mobile_geofences_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "unidades_organizacionais"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_verification_sessions" ADD CONSTRAINT "face_verification_sessions_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "face_mobile_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_events" ADD CONSTRAINT "face_mobile_events_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "face_mobile_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_events" ADD CONSTRAINT "face_mobile_events_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "face_mobile_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_events" ADD CONSTRAINT "face_mobile_events_geofenceId_fkey" FOREIGN KEY ("geofenceId") REFERENCES "face_mobile_geofences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_mobile_events" ADD CONSTRAINT "face_mobile_events_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "face_verification_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_template_versions" ADD CONSTRAINT "face_template_versions_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
