import { describe, expect, it } from "vitest";
import { formatMoneyCents, formatWeightKg } from "./format";

describe("integer display formatters", () => {
  it("formats cents as dollars", () => {
    expect(formatMoneyCents(750000)).toBe("7,500 USD");
  });

  it("formats kilograms as tons", () => {
    expect(formatWeightKg(25000)).toBe("25 طن");
  });

  it("does not convert decimals or unsafe values", () => {
    expect(formatMoneyCents(12.5)).toBe("—");
    expect(formatWeightKg("25000")).toBe("25 طن");
  });
});
