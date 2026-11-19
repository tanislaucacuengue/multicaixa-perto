import { boolean, date, decimal, index, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin", "technician"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const waterPoints = mysqlTable("water_points", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 120 }).notNull(),
  description: text("description"),
  municipality: varchar("municipality", { length: 120 }).notNull(),
  province: varchar("province", { length: 120 }).notNull(),
  community: varchar("community", { length: 160 }),
  locationLabel: varchar("locationLabel", { length: 255 }),
  latitude: decimal("latitude", { precision: 10, scale: 7 }),
  longitude: decimal("longitude", { precision: 10, scale: 7 }),
  state: mysqlEnum("state", ["OPERACIONAL", "INDISPONIVEL", "EM_MANUTENCAO", "NAO_VERIFICADO", "DESACTIVADO"]).default("NAO_VERIFICADO").notNull(),
  sourceType: mysqlEnum("sourceType", ["public_source", "field_verified", "community_report", "demo"]).notNull(),
  sourceName: varchar("sourceName", { length: 180 }).notNull(),
  sourceUrl: varchar("sourceUrl", { length: 500 }).notNull(),
  sourceRecordId: varchar("sourceRecordId", { length: 160 }).notNull().unique(),
  sourceUpdatedAt: timestamp("sourceUpdatedAt"),
  lastVerifiedAt: timestamp("lastVerifiedAt"),
  isDemo: boolean("isDemo").default(false).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdBy: int("createdBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  sourceIdx: index("water_points_source_idx").on(table.sourceType),
  municipalityIdx: index("water_points_municipality_idx").on(table.municipality),
}));

export const incidents = mysqlTable("incidents", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  pointId: int("pointId").notNull(),
  category: varchar("category", { length: 80 }).notNull(),
  description: text("description").notNull(),
  contactOptional: varchar("contactOptional", { length: 180 }),
  state: mysqlEnum("state", ["PENDENTE_DE_VERIFICACAO", "EM_ANALISE", "CONFIRMADA", "ENCAMINHADA", "RESOLVIDA", "REJEITADA", "FECHADA"]).default("PENDENTE_DE_VERIFICACAO").notNull(),
  verifiedBy: int("verifiedBy"),
  verifiedAt: timestamp("verifiedAt"),
  assignedTo: int("assignedTo"),
  resolutionNote: text("resolutionNote"),
  submittedAt: timestamp("submittedAt").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  pointIdx: index("incidents_point_idx").on(table.pointId),
  stateIdx: index("incidents_state_idx").on(table.state),
}));

export const maintenances = mysqlTable("maintenances", {
  id: int("id").autoincrement().primaryKey(),
  pointId: int("pointId").notNull(),
  incidentId: int("incidentId"),
  technicianId: int("technicianId"),
  state: mysqlEnum("state", ["PLANEADA", "ATRIBUIDA", "EM_CURSO", "CONCLUIDA", "CANCELADA"]).default("PLANEADA").notNull(),
  descriptionWork: text("descriptionWork"),
  result: text("result"),
  plannedDate: date("plannedDate"),
  startedAt: timestamp("startedAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  pointIdx: index("maintenances_point_idx").on(table.pointId),
  stateIdx: index("maintenances_state_idx").on(table.state),
}));

export const stateHistory = mysqlTable("state_history", {
  id: int("id").autoincrement().primaryKey(),
  entityType: varchar("entityType", { length: 40 }).notNull(),
  entityId: int("entityId").notNull(),
  previousState: varchar("previousState", { length: 60 }),
  newState: varchar("newState", { length: 60 }).notNull(),
  observation: text("observation"),
  changedBy: int("changedBy"),
  changedAt: timestamp("changedAt").defaultNow().notNull(),
}, table => ({
  entityIdx: index("state_history_entity_idx").on(table.entityType, table.entityId),
}));

export const auditLogs = mysqlTable("audit_logs", {
  id: int("id").autoincrement().primaryKey(),
  actorUserId: int("actorUserId"),
  action: varchar("action", { length: 80 }).notNull(),
  entity: varchar("entity", { length: 80 }).notNull(),
  entityId: int("entityId"),
  details: text("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type WaterPoint = typeof waterPoints.$inferSelect;
export type Incident = typeof incidents.$inferSelect;
export type Maintenance = typeof maintenances.$inferSelect;
