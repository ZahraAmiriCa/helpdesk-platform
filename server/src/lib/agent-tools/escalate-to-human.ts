import { tool } from "ai";
import { z } from "zod/v4";

export interface EscalateToHumanResult {
  escalated: true;
  reason: string;
}

/**
 * Lets the agent explicitly hand a ticket off to a human, with a reason.
 *
 * This tool intentionally does NOT touch the database itself — it only
 * returns a structured result. The calling worker (auto-resolve-ticket.ts)
 * is responsible for interpreting an escalate call and performing the
 * actual `prisma.ticket.update`, keeping all ticket-status writes in one
 * place and making this tool trivially testable in isolation.
 */
export const escalateToHuman = tool({
  description:
    "Escalate this ticket to a human agent instead of answering it " +
    "yourself. Call this when: the knowledge base doesn't cover the " +
    "question, the customer threatens legal action, a refund is requested " +
    "outside the 30-day window or no purchase record is found, the " +
    "customer disputes a charge or mentions a chargeback, the issue " +
    "involves account security, or you are not confident in the answer. " +
    "Always include a specific, concrete reason.",
  inputSchema: z.object({
    reason: z.string().trim().min(1, "A reason for escalation is required"),
  }),
  execute: async ({ reason }): Promise<EscalateToHumanResult> => {
    return { escalated: true, reason };
  },
});
