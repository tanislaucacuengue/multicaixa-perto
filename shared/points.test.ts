import { describe, expect, it } from "vitest";
import { POINT_STATE_LABELS, VERIFICATION_LABELS } from "./points";

describe("AquaPonto data labels", () => {
  it("keeps operational state labels in Portuguese", () => {
    expect(POINT_STATE_LABELS.NAO_VERIFICADO).toBe("Não verificado");
    expect(POINT_STATE_LABELS.OPERACIONAL).toBe("Operacional");
  });

  it("distinguishes public source from demonstration", () => {
    expect(VERIFICATION_LABELS.public_source).toBe("Fonte pública");
    expect(VERIFICATION_LABELS.demo).toBe("Demonstração");
  });
});
