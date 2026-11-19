import { desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { nanoid } from "nanoid";
import { InsertUser, Incident, Maintenance, incidents, maintenances, users, waterPoints, stateHistory, auditLogs } from "../drizzle/schema";
import type { WaterPoint as PublicWaterPoint } from "@shared/points";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

function publicPointToInsert(point: PublicWaterPoint, createdBy?: number) {
  return {
    code: `OSM-${point.sourceRecordId.replace("/", "-")}`.slice(0, 40),
    name: point.name,
    type: point.type,
    description: point.description,
    municipality: point.municipality,
    province: point.province,
    community: point.community,
    locationLabel: point.locationLabel,
    latitude: String(point.latitude),
    longitude: String(point.longitude),
    state: point.state,
    sourceType: point.sourceType,
    sourceName: point.sourceName,
    sourceUrl: point.sourceUrl,
    sourceRecordId: point.sourceRecordId,
    sourceUpdatedAt: point.sourceUpdatedAt ? new Date(point.sourceUpdatedAt) : null,
    lastVerifiedAt: point.lastVerifiedAt ? new Date(point.lastVerifiedAt) : null,
    isDemo: point.isDemo,
    isActive: true,
    createdBy,
  };
}

export async function ensureWaterPoint(point: PublicWaterPoint, createdBy?: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select().from(waterPoints).where(eq(waterPoints.sourceRecordId, point.sourceRecordId)).limit(1);
  if (existing[0]) return existing[0];
  const inserted = await db.insert(waterPoints).values(publicPointToInsert(point, createdBy));
  const id = Number(inserted[0].insertId);
  const result = await db.select().from(waterPoints).where(eq(waterPoints.id, id)).limit(1);
  if (!result[0]) throw new Error("Ponto não foi persistido");
  return result[0];
}

function incidentCode() {
  return `AP-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${nanoid(5).toUpperCase()}`;
}

export async function createIncident(input: { point: PublicWaterPoint; category: string; description: string; contactOptional?: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const point = await ensureWaterPoint(input.point);
  const code = incidentCode();
  const id = await db.transaction(async tx => {
    const inserted = await tx.insert(incidents).values({ code, pointId: point.id, category: input.category, description: input.description, contactOptional: input.contactOptional ?? null, state: "PENDENTE_DE_VERIFICACAO" });
    const incidentId = Number(inserted[0].insertId);
    await tx.insert(stateHistory).values({ entityType: "incident", entityId: incidentId, previousState: null, newState: "PENDENTE_DE_VERIFICACAO", observation: "Ocorrência submetida pela área comunitária." });
    await tx.insert(auditLogs).values({ actorUserId: null, action: "CREATE_INCIDENT", entity: "incident", entityId: incidentId, details: JSON.stringify({ source: "community", pointId: point.id, category: input.category }) });
    return incidentId;
  });
  const result = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
  return result[0];
}

export async function getIncidentByCode(code: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select({ incident: incidents, point: waterPoints }).from(incidents).leftJoin(waterPoints, eq(incidents.pointId, waterPoints.id)).where(eq(incidents.code, code)).limit(1);
  return result[0];
}

export async function listIncidents() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select({ incident: incidents, point: waterPoints, assignee: users }).from(incidents).leftJoin(waterPoints, eq(incidents.pointId, waterPoints.id)).leftJoin(users, eq(incidents.assignedTo, users.id)).orderBy(desc(incidents.submittedAt)).limit(100);
}

export async function updateIncidentState(id: number, nextState: Incident["state"], userId: number, observation: string, assignedTo?: number | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const current = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
  if (!current[0]) throw new Error("Ocorrência não encontrada");
  if (assignedTo !== undefined && assignedTo !== null) {
    const assignee = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, assignedTo)).limit(1);
    if (!assignee[0] || (assignee[0].role !== "admin" && assignee[0].role !== "technician")) throw new Error("O responsável indicado não é um técnico autorizado");
  }
  const nextAssignee = assignedTo === undefined ? current[0].assignedTo : assignedTo;
  await db.transaction(async tx => {
    await tx.update(incidents).set({ state: nextState, verifiedBy: userId, verifiedAt: new Date(), resolutionNote: observation || null, assignedTo: nextAssignee }).where(eq(incidents.id, id));
    await tx.insert(stateHistory).values({ entityType: "incident", entityId: id, previousState: current[0].state, newState: nextState, observation, changedBy: userId });
    await tx.insert(auditLogs).values({ actorUserId: userId, action: "UPDATE_STATE", entity: "incident", entityId: id, details: JSON.stringify({ from: current[0].state, to: nextState, observation, assignedTo: nextAssignee }) });
  });
  return getIncidentById(id);
}

async function getIncidentById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select({ incident: incidents, point: waterPoints, assignee: users }).from(incidents).leftJoin(waterPoints, eq(incidents.pointId, waterPoints.id)).leftJoin(users, eq(incidents.assignedTo, users.id)).where(eq(incidents.id, id)).limit(1);
  return result[0];
}

export async function createMaintenance(input: { pointId: number; incidentId?: number | null; technicianId?: number | null; plannedDate?: string | null; descriptionWork?: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const point = await db.select({ id: waterPoints.id }).from(waterPoints).where(eq(waterPoints.id, input.pointId)).limit(1);
  if (!point[0]) throw new Error("O ponto da intervenção não existe na base de dados");
  if (input.incidentId) {
    const incident = await db.select({ id: incidents.id, pointId: incidents.pointId }).from(incidents).where(eq(incidents.id, input.incidentId)).limit(1);
    if (!incident[0]) throw new Error("A ocorrência associada não existe");
    if (incident[0].pointId !== input.pointId) throw new Error("A ocorrência associada pertence a outro ponto");
  }
  if (input.technicianId) {
    const technician = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, input.technicianId)).limit(1);
    if (!technician[0] || (technician[0].role !== "admin" && technician[0].role !== "technician")) throw new Error("O responsável indicado não é um técnico autorizado");
  }
  const initialState = input.technicianId ? "ATRIBUIDA" : "PLANEADA";
  const id = await db.transaction(async tx => {
    const inserted = await tx.insert(maintenances).values({ ...input, state: initialState, plannedDate: input.plannedDate ? new Date(`${input.plannedDate}T00:00:00`) : null });
    const maintenanceId = Number(inserted[0].insertId);
    await tx.insert(stateHistory).values({ entityType: "maintenance", entityId: maintenanceId, previousState: null, newState: initialState, observation: "Intervenção criada na área operacional." });
    await tx.insert(auditLogs).values({ actorUserId: null, action: "CREATE_MAINTENANCE", entity: "maintenance", entityId: maintenanceId, details: JSON.stringify({ pointId: input.pointId, incidentId: input.incidentId ?? null, technicianId: input.technicianId ?? null }) });
    return maintenanceId;
  });
  return db.select().from(maintenances).where(eq(maintenances.id, id)).limit(1).then(rows => rows[0]);
}

export async function updateMaintenance(id: number, userId: number, nextState: Maintenance["state"], descriptionWork: string | null, result: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const current = await db.select().from(maintenances).where(eq(maintenances.id, id)).limit(1);
  if (!current[0]) throw new Error("Intervenção não encontrada");
  if (nextState === "CONCLUIDA" && (!descriptionWork || descriptionWork.trim().length < 8 || !result || result.trim().length < 8)) {
    throw new Error("A conclusão exige descrição do trabalho e resultado.");
  }
  const now = new Date();
  const startedAt = nextState === "EM_CURSO" && !current[0].startedAt ? now : current[0].startedAt;
  const completedAt = nextState === "CONCLUIDA" ? now : null;
  await db.transaction(async tx => {
    await tx.update(maintenances).set({ state: nextState, descriptionWork: descriptionWork?.trim() || current[0].descriptionWork, result: result?.trim() || current[0].result, startedAt, completedAt }).where(eq(maintenances.id, id));
    await tx.insert(stateHistory).values({ entityType: "maintenance", entityId: id, previousState: current[0].state, newState: nextState, observation: result?.trim() || descriptionWork?.trim() || null, changedBy: userId });
    await tx.insert(auditLogs).values({ actorUserId: userId, action: "UPDATE_MAINTENANCE", entity: "maintenance", entityId: id, details: JSON.stringify({ from: current[0].state, to: nextState }) });
  });
  return db.select({ maintenance: maintenances, point: waterPoints, technician: users }).from(maintenances).leftJoin(waterPoints, eq(maintenances.pointId, waterPoints.id)).leftJoin(users, eq(maintenances.technicianId, users.id)).where(eq(maintenances.id, id)).limit(1).then(rows => rows[0]);
}

export async function listMaintenances() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select({ maintenance: maintenances, point: waterPoints, technician: users }).from(maintenances).leftJoin(waterPoints, eq(maintenances.pointId, waterPoints.id)).leftJoin(users, eq(maintenances.technicianId, users.id)).orderBy(desc(maintenances.createdAt)).limit(100);
}

export async function listTechnicians() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users).where(inArray(users.role, ["admin", "technician"])).orderBy(users.name).limit(100);
}

export async function getDashboard() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [points, incidentsPending, incidentsActive, resolved, maintenanceDone] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(waterPoints).where(eq(waterPoints.isActive, true)),
    db.select({ count: sql<number>`count(*)` }).from(incidents).where(eq(incidents.state, "PENDENTE_DE_VERIFICACAO")),
    db.select({ count: sql<number>`count(*)` }).from(incidents).where(inArray(incidents.state, ["CONFIRMADA", "ENCAMINHADA"])),
    db.select({ count: sql<number>`count(*)` }).from(incidents).where(eq(incidents.state, "RESOLVIDA")),
    db.select({ count: sql<number>`count(*)` }).from(maintenances).where(eq(maintenances.state, "CONCLUIDA")),
  ]);
  return { activePoints: Number(points[0]?.count ?? 0), pendingIncidents: Number(incidentsPending[0]?.count ?? 0), activeIncidents: Number(incidentsActive[0]?.count ?? 0), resolvedIncidents: Number(resolved[0]?.count ?? 0), completedMaintenance: Number(maintenanceDone[0]?.count ?? 0) };
}
