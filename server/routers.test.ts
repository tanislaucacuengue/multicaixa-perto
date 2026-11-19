import { describe, expect, it, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { resetIncidentSubmissionBuckets } from "./rateLimit";
import { consumeIncidentSubmission } from "./rateLimit";

function context(user: TrpcContext["user"]): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {}, ip: "203.0.113.10" } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

const technician = {
  id: 7,
  openId: "tech-open-id",
  name: "Técnico",
  email: "tech@example.com",
  loginMethod: "manus",
  role: "technician" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

const ordinaryUser = { ...technician, role: "user" as const };

describe("AquaPonto operational permissions", () => {
  beforeEach(() => resetIncidentSubmissionBuckets());

  it("rejects protected reads without an authenticated session", async () => {
    const caller = appRouter.createCaller(context(null));
    await expect(caller.operations.dashboard()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects an authenticated ordinary user from operations", async () => {
    const caller = appRouter.createCaller(context(ordinaryUser));
    await expect(caller.operations.dashboard()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("validates incident input before using the database", async () => {
    const caller = appRouter.createCaller(context(null));
    await expect(caller.incidents.submit({ category: "", description: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects a completed maintenance without work and result", async () => {
    const caller = appRouter.createCaller(context(technician));
    await expect(caller.operations.updateMaintenance({ id: 1, state: "CONCLUIDA", descriptionWork: "curto", result: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("limits repeated public submissions per access key", () => {
    for (let attempt = 0; attempt < 5; attempt += 1) expect(consumeIncidentSubmission("incident:test", 1000)).toMatchObject({ allowed: true });
    expect(consumeIncidentSubmission("incident:test", 1000)).toMatchObject({ allowed: false, remaining: 0 });
  });
});
