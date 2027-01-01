import { describe, expect, it } from "vitest";
import { demoFacts, demoRequirements, scenarios } from "@/mocks/fixtures";

describe("fictional demo fixtures", () => {
  it("contains a confirmed and pending fact mix", () => {
    expect(demoFacts.some((fact) => fact.status === "confirmed")).toBe(true);
    expect(demoFacts.some((fact) => fact.status === "pending")).toBe(true);
  });

  it("provides distinct requirement states", () => {
    expect(new Set(demoRequirements.map((item) => item.state)).size).toBeGreaterThan(1);
  });

  it("includes all primary demonstration scenarios", () => {
    expect(scenarios.map((scenario) => scenario.id)).toContain("changed-facts");
    expect(scenarios.map((scenario) => scenario.id)).toContain("human-review");
  });
});
