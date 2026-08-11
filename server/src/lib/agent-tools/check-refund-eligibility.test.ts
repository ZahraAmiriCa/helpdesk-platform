import { describe, it, expect } from "bun:test";
import {
  evaluateRefundEligibility,
  checkRefundEligibility,
  type RefundEligibilityResult,
} from "./check-refund-eligibility";
import type { MockPurchase } from "./mock-purchases";

const NOW = new Date("2026-08-11T00:00:00Z");

function purchase(overrides: Partial<MockPurchase>): MockPurchase {
  return {
    email: "test@example.com",
    courseName: "Test Course",
    purchaseDate: "2026-08-01",
    percentCompleted: 0,
    ...overrides,
  };
}

describe("evaluateRefundEligibility", () => {
  it("grants a full refund within the window with no progress", () => {
    const result = evaluateRefundEligibility(
      purchase({ purchaseDate: "2026-08-01", percentCompleted: 0 }),
      NOW
    );
    expect(result.eligibility).toBe("full");
    expect(result.found).toBe(true);
  });

  it("grants a partial refund within the window with some progress", () => {
    const result = evaluateRefundEligibility(
      purchase({ purchaseDate: "2026-07-20", percentCompleted: 45 }),
      NOW
    );
    expect(result.eligibility).toBe("partial");
  });

  it("denies a refund when completion is >= 80%, even within the window", () => {
    const result = evaluateRefundEligibility(
      purchase({ purchaseDate: "2026-08-05", percentCompleted: 80 }),
      NOW
    );
    expect(result.eligibility).toBe("none");
    expect(result.reason).toMatch(/80%/);
  });

  it("denies a refund when outside the 30-day window", () => {
    const result = evaluateRefundEligibility(
      purchase({ purchaseDate: "2026-01-15", percentCompleted: 30 }),
      NOW
    );
    expect(result.eligibility).toBe("none");
    expect(result.reason).toMatch(/window/);
  });

  it("treats exactly 30 days as still within the window", () => {
    const result = evaluateRefundEligibility(
      purchase({ purchaseDate: "2026-07-12", percentCompleted: 0 }),
      NOW
    );
    expect(result.eligibility).toBe("full");
  });
});

describe("checkRefundEligibility tool", () => {
  const callOptions = { toolCallId: "test-call", messages: [] };

  it("returns eligibility for a known purchaser", async () => {
    const result = (await checkRefundEligibility.execute!(
      { customerEmail: "jane.doe@example.com" },
      callOptions
    )) as RefundEligibilityResult;
    expect(result.found).toBe(true);
    expect(["full", "partial", "none"]).toContain(result.eligibility);
  });

  it("is case-insensitive on email lookup", async () => {
    const result = (await checkRefundEligibility.execute!(
      { customerEmail: "JANE.DOE@EXAMPLE.COM" },
      callOptions
    )) as RefundEligibilityResult;
    expect(result.found).toBe(true);
  });

  it("returns 'unknown' for an email with no purchase record", async () => {
    const result = (await checkRefundEligibility.execute!(
      { customerEmail: "nobody@example.com" },
      callOptions
    )) as RefundEligibilityResult;
    expect(result.found).toBe(false);
    expect(result.eligibility).toBe("unknown");
  });
});
