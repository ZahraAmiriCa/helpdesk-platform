import { tool } from "ai";
import { z } from "zod/v4";
import { findPurchaseByEmail, type MockPurchase } from "./mock-purchases";

// Refund policy, per server/knowledge-base.md (§4 Refund Policy):
//   - 30-day money-back guarantee.
//   - Full refund if requested within 30 days of purchase.
//   - Partial refund available if less than 80% of the course has been completed.
//   - No refund if 80% or more of the course has been completed.
//
// The knowledge base doesn't fully disambiguate how the 30-day window and the
// completion percentage interact, so this tool applies the following
// deterministic reading (documented here since it's a judgment call):
//   1. Outside the 30-day window            -> no refund.
//   2. Within the window, >=80% completed   -> no refund.
//   3. Within the window, >0% completed     -> partial refund.
//   4. Within the window, 0% completed      -> full refund.

export type RefundEligibility = "full" | "partial" | "none" | "unknown";

export interface RefundEligibilityResult {
  found: boolean;
  eligibility: RefundEligibility;
  reason: string;
  purchase?: {
    courseName: string;
    purchaseDate: string;
    percentCompleted: number;
    daysSincePurchase: number;
  };
}

const REFUND_WINDOW_DAYS = 30;
const COMPLETION_THRESHOLD_PERCENT = 80;

function daysBetween(from: Date, to: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((to.getTime() - from.getTime()) / msPerDay);
}

/**
 * Pure business-rule evaluation, separated from the tool wrapper and the
 * purchase lookup so it can be unit tested directly with fixed inputs
 * (including an injectable `now`, to avoid flaky date-dependent tests).
 */
export function evaluateRefundEligibility(
  purchase: MockPurchase,
  now: Date = new Date()
): RefundEligibilityResult {
  const purchaseDate = new Date(purchase.purchaseDate);
  const daysSincePurchase = daysBetween(purchaseDate, now);

  const purchaseInfo = {
    courseName: purchase.courseName,
    purchaseDate: purchase.purchaseDate,
    percentCompleted: purchase.percentCompleted,
    daysSincePurchase,
  };

  if (daysSincePurchase > REFUND_WINDOW_DAYS) {
    return {
      found: true,
      eligibility: "none",
      reason:
        `Purchase was made ${daysSincePurchase} days ago, which is outside ` +
        `the ${REFUND_WINDOW_DAYS}-day refund window.`,
      purchase: purchaseInfo,
    };
  }

  if (purchase.percentCompleted >= COMPLETION_THRESHOLD_PERCENT) {
    return {
      found: true,
      eligibility: "none",
      reason:
        `Customer has completed ${purchase.percentCompleted}% of the course, ` +
        `which meets or exceeds the ${COMPLETION_THRESHOLD_PERCENT}% threshold ` +
        "for no refund.",
      purchase: purchaseInfo,
    };
  }

  if (purchase.percentCompleted > 0) {
    return {
      found: true,
      eligibility: "partial",
      reason:
        `Purchase is within the ${REFUND_WINDOW_DAYS}-day window and the ` +
        `customer has completed ${purchase.percentCompleted}% of the course, ` +
        "so a partial refund applies.",
      purchase: purchaseInfo,
    };
  }

  return {
    found: true,
    eligibility: "full",
    reason:
      `Purchase is within the ${REFUND_WINDOW_DAYS}-day window and the ` +
      "customer has not started the course, so a full refund applies.",
    purchase: purchaseInfo,
  };
}

export const checkRefundEligibility = tool({
  description:
    "Look up a customer's purchase by email and determine their refund " +
    "eligibility (full, partial, or none) based on the support team's " +
    "refund policy. Use this for any refund-related request before " +
    "responding to the customer. If no purchase record is found, treat " +
    "that as a reason to escalate rather than guessing.",
  inputSchema: z.object({
    customerEmail: z.email("Invalid email address"),
  }),
  execute: async ({ customerEmail }): Promise<RefundEligibilityResult> => {
    const purchase = findPurchaseByEmail(customerEmail);

    if (!purchase) {
      return {
        found: false,
        eligibility: "unknown",
        reason: `No purchase record found for ${customerEmail}.`,
      };
    }

    return evaluateRefundEligibility(purchase);
  },
});
