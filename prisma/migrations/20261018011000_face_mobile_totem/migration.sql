-- CreateTable
CREATE TABLE "face_totems_v2" (
    "id" UUID NOT NULL,
    "orgaoId" UUID NOT NULL,
    "unidadeId" UUID NOT NULL,
    "policyId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "location" VARCHAR(200) NOT NULL,
    "camera" VARCHAR(100) NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "revokedAt" TIMESTAMP(3),
    "agentVersion" VARCHAR(80),
    "lastSeenAt" TIMESTAMP(3),
    "nonceHash" VARCHAR(64),
    "sessionExpiresAt" TIMESTAMP(3),
    "lastSequence" INTEGER NOT NULL DEFAULT 0,
    "lastCaptureHash" VARCHAR(64),

    CONSTRAINT "face_totems_v2_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "face_totem_events_v2" (
    "id" UUID NOT NULL,
    "totemId" UUID NOT NULL,
    "servidorId" UUID NOT NULL,
    "cycleId" UUID NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" VARCHAR(25) NOT NULL DEFAULT 'PROCESSING',
    "marcacaoId" UUID,

    CONSTRAINT "face_totem_events_v2_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "face_totems_v2_tokenHash_key" ON "face_totems_v2"("tokenHash");

-- CreateIndex
CREATE INDEX "face_totems_v2_orgaoId_unidadeId_enabled_idx" ON "face_totems_v2"("orgaoId", "unidadeId", "enabled");

-- CreateIndex
CREATE INDEX "face_totem_events_v2_totemId_servidorId_capturedAt_idx" ON "face_totem_events_v2"("totemId", "servidorId", "capturedAt");

-- CreateIndex
CREATE UNIQUE INDEX "face_totem_events_v2_totemId_servidorId_cycleId_key" ON "face_totem_events_v2"("totemId", "servidorId", "cycleId");

-- AddForeignKey
ALTER TABLE "face_totems_v2" ADD CONSTRAINT "face_totems_v2_orgaoId_fkey" FOREIGN KEY ("orgaoId") REFERENCES "orgaos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_totems_v2" ADD CONSTRAINT "face_totems_v2_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "unidades_organizacionais"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_totems_v2" ADD CONSTRAINT "face_totems_v2_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "face_mobile_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_totem_events_v2" ADD CONSTRAINT "face_totem_events_v2_totemId_fkey" FOREIGN KEY ("totemId") REFERENCES "face_totems_v2"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "face_totem_events_v2" ADD CONSTRAINT "face_totem_events_v2_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
