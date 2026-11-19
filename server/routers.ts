import { COOKIE_NAME, NOT_ADMIN_ERR_MSG } from "@shared/const";
import type { Incident, Maintenance } from "../drizzle/schema";
import { createIncident, createMaintenance, getDashboard, getIncidentByCode, listIncidents, listMaintenances, listTechnicians, updateIncidentState, updateMaintenance } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { getWaterPoint, listWaterPoints } from "./sources/overpass";
import { TRPCError } from "@trpc/server";
import { consumeIncidentSubmission } from "./rateLimit";

function recordInput(value: unknown) {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function requireString(value: unknown, label: string, maxLength: number) {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > maxLength) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `${label} é obrigatório e tem um limite de ${maxLength} caracteres.` });
  }
  return value.trim();
}

function canOperate(role: string) {
  if (role !== "admin" && role !== "technician") throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  points: router({
    list: publicProcedure.input((value: unknown) => {
      const raw = recordInput(value);
      return { query: typeof raw.query === "string" ? raw.query : undefined, type: typeof raw.type === "string" ? raw.type : undefined, state: typeof raw.state === "string" ? raw.state as never : undefined, source: typeof raw.source === "string" ? raw.source as never : undefined };
    }).query(({ input }) => listWaterPoints(input)),
    get: publicProcedure.input((value: unknown) => String(value ?? "")).query(({ input }) => getWaterPoint(input)),
  }),
  incidents: router({
    submit: publicProcedure.input((value: unknown) => recordInput(value)).mutation(async ({ ctx, input }) => {
      const pointId = requireString(input.pointId, "O ponto", 120);
      const category = requireString(input.category, "A categoria", 80);
      const description = requireString(input.description, "A descrição", 2000);
      const contact = typeof input.contactOptional === "string" ? input.contactOptional.trim().slice(0, 180) : null;
      // O proxy pode fornecer cabeçalhos forwarded controlados pelo cliente; o limiter usa apenas o IP que o Express determinou.
      const remote = ctx.req.ip;
      const rateKey = `incident:${remote || "unknown"}`;
      if (!consumeIncidentSubmission(rateKey).allowed) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Foram recebidas várias ocorrências deste acesso. Tente novamente mais tarde." });
      const point = await getWaterPoint(pointId);
      if (!point) throw new TRPCError({ code: "BAD_REQUEST", message: "O ponto seleccionado já não está disponível na fonte pública." });
      const incident = await createIncident({ point, category, description, contactOptional: contact || null });
      return { code: incident?.code ?? "", state: incident?.state ?? "PENDENTE_DE_VERIFICACAO" };
    }),
    track: publicProcedure.input((value: unknown) => requireString(value, "O código", 32)).query(async ({ input }) => {
      const result = await getIncidentByCode(input);
      if (!result) return null;
      const { contactOptional: _privateContact, ...publicIncident } = result.incident;
      return { incident: publicIncident, point: result.point };
    }),
    list: protectedProcedure.query(async ({ ctx }) => { canOperate(ctx.user.role); return listIncidents(); }),
    updateState: protectedProcedure.input((value: unknown) => recordInput(value)).mutation(async ({ ctx, input }) => {
      canOperate(ctx.user.role);
      const id = Number(input.id);
      const nextState = requireString(input.nextState, "O estado", 60) as Incident["state"];
      const observation = requireString(input.observation, "A observação", 1200);
      if (!Number.isInteger(id) || id < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "Ocorrência inválida." });
      const allowed = ["PENDENTE_DE_VERIFICACAO", "EM_ANALISE", "CONFIRMADA", "ENCAMINHADA", "RESOLVIDA", "REJEITADA", "FECHADA"];
      if (!allowed.includes(nextState)) throw new TRPCError({ code: "BAD_REQUEST", message: "Transição de estado inválida." });
      if (nextState === "REJEITADA" && observation.length < 8) throw new TRPCError({ code: "BAD_REQUEST", message: "Uma rejeição exige um motivo claro." });
      const assignedTo = input.assignedTo === null || input.assignedTo === "" ? null : input.assignedTo === undefined ? undefined : Number(input.assignedTo);
      if (assignedTo !== undefined && assignedTo !== null && (!Number.isInteger(assignedTo) || assignedTo < 1)) throw new TRPCError({ code: "BAD_REQUEST", message: "Responsável inválido." });
      return updateIncidentState(id, nextState, ctx.user.id, observation, assignedTo);
    }),
  }),
  operations: router({
    dashboard: protectedProcedure.query(async ({ ctx }) => { canOperate(ctx.user.role); return getDashboard(); }),
    technicians: protectedProcedure.query(async ({ ctx }) => { canOperate(ctx.user.role); return listTechnicians(); }),
    maintenances: protectedProcedure.query(async ({ ctx }) => { canOperate(ctx.user.role); return listMaintenances(); }),
    createMaintenance: protectedProcedure.input((value: unknown) => recordInput(value)).mutation(async ({ ctx, input }) => {
      canOperate(ctx.user.role);
      const pointId = Number(input.pointId);
      if (!Number.isInteger(pointId) || pointId < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "Ponto inválido." });
      const descriptionWork = typeof input.descriptionWork === "string" ? input.descriptionWork.trim().slice(0, 2000) : null;
      return createMaintenance({ pointId, incidentId: input.incidentId ? Number(input.incidentId) : null, technicianId: input.technicianId ? Number(input.technicianId) : null, plannedDate: typeof input.plannedDate === "string" ? input.plannedDate : null, descriptionWork });
    }),
    updateMaintenance: protectedProcedure.input((value: unknown) => recordInput(value)).mutation(async ({ ctx, input }) => {
      canOperate(ctx.user.role);
      const id = Number(input.id);
      const nextState = requireString(input.state, "O estado", 30) as Maintenance["state"];
      const allowed = ["PLANEADA", "ATRIBUIDA", "EM_CURSO", "CONCLUIDA", "CANCELADA"];
      if (!Number.isInteger(id) || id < 1 || !allowed.includes(nextState)) throw new TRPCError({ code: "BAD_REQUEST", message: "Intervenção ou estado inválido." });
      const descriptionWork = typeof input.descriptionWork === "string" ? input.descriptionWork.trim().slice(0, 2000) : null;
      const result = typeof input.result === "string" ? input.result.trim().slice(0, 2000) : null;
      if (nextState === "CONCLUIDA" && (!descriptionWork || descriptionWork.length < 8 || !result || result.length < 8)) throw new TRPCError({ code: "BAD_REQUEST", message: "A conclusão exige descrição do trabalho e resultado." });
      return updateMaintenance(id, ctx.user.id, nextState, descriptionWork, result);
    }),
  }),
});

export type AppRouter = typeof appRouter;
