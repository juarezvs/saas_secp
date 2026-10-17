import { z } from "zod";

export const modalitySchema = z.enum([
  "WEB_FACE", "FIRST_FACE_BUTTON", "TOTEM", "WEB_ENROLLMENT",
  "ASSISTED_ENROLLMENT", "MOBILE_ONLINE", "MOBILE_ENROLLMENT", "MOBILE_OFFLINE",
]);
export type Modality = z.infer<typeof modalitySchema>;
const coordinate = z.object({ latitude: z.number().min(-85).max(85), longitude: z.number().min(-180).max(180) }).strict();
export const geometrySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("circle"), center: coordinate, radiusM: z.number().min(5).max(100000) }).strict(),
  z.object({ type: z.literal("polygon"), vertices: z.array(coordinate).min(3).max(200) }).strict(),
]);
export type Coordinate = z.infer<typeof coordinate>;
export type Geometry = z.infer<typeof geometrySchema>;
export const locationSchema = coordinate.extend({
  accuracyM: z.number().positive().max(100000), measuredAt: z.iso.datetime(), mocked: z.boolean(),
}).strict();
export const mobileEventSchema = z.object({
  version: z.literal(1), eventId: z.uuid(), deviceId: z.uuid(), policyId: z.uuid(),
  geofenceId: z.uuid(), geofenceVersion: z.number().int().positive(),
  capturedAt: z.iso.datetime(), location: locationSchema,
  clock: z.object({ anchorId: z.uuid(), bootId: z.string().min(16).max(100), elapsedMs: z.number().int().nonnegative() }).strict(),
  verificationId: z.uuid(), offline: z.boolean(), signature: z.string().min(80).max(256),
}).strict();
export type MobileEvent = z.infer<typeof mobileEventSchema>;
export type EventState = "RECEIVED" | "VALIDATING" | "CONFIRMED" | "REJECTED" | "REVIEW" | "TEMPORARY_ERROR";
export const policyInputSchema = z.object({
  orgaoId: z.uuid(), unidadeId: z.uuid().nullable(), servidorId: z.uuid().nullable(),
  modality: modalitySchema, enabled: z.boolean().default(false),
  validFrom: z.iso.datetime(), validUntil: z.iso.datetime(),
  authorizationReference: z.string().min(5).max(500), legalBasisReference: z.string().min(5).max(500),
  homologationReference: z.string().min(5).max(500), modelVersion: z.string().min(5).max(150),
  padVersion: z.string().min(5).max(150), maxAccuracyM: z.number().min(1).max(200),
  maxSyncHours: z.number().int().min(1).max(72), maxDevices: z.number().int().min(1).max(5),
}).strict().refine(p => Date.parse(p.validUntil) > Date.parse(p.validFrom), { message: "Vigência inválida" });
