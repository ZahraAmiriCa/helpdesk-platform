import type { PgBoss } from "pg-boss";
import { generateText, stepCountIs } from "ai";
import { openai } from "@ai-sdk/openai";
import Sentry from "./sentry";
import prisma from "../db";
import { sendEmailJob } from "./send-email";
import {
  searchKnowledgeBase,
  checkRefundEligibility,
  escalateToHuman,
  type EscalateToHumanResult,
} from "./agent-tools";

const QUEUE_NAME = "auto-resolve-ticket";

interface AutoResolveJobData {
  ticketId: number;
  subject: string;
  body: string;
  senderName: string;
  senderEmail: string;
}

export async function registerAutoResolveWorker(boss: PgBoss): Promise<void> {
  await boss.createQueue(QUEUE_NAME, {
    retryLimit: 3,
    retryDelay: 30,
    retryBackoff: true,
  });

  await boss.work<AutoResolveJobData>(QUEUE_NAME, async (jobs) => {
    const { ticketId, subject, body, senderName, senderEmail } = jobs[0]!.data;
    const firstName = senderName.split(" ")[0];

    await prisma.ticket.update({
      where: { id: ticketId },
      data: { status: "processing" },
    });

    let result;
    try {
      result = await generateText({
        model: openai("gpt-5-nano"),
        system:
          "You are a friendly and professional support agent for Code with Mosh. " +
          "You have three tools available: searchKnowledgeBase (use before " +
          "answering any general or technical question), checkRefundEligibility " +
          "(use for any refund-related request), and escalateToHuman (call this " +
          "— do not just say so in text — instead of answering when you can't " +
          "confidently resolve the ticket: the knowledge base has no relevant " +
          "info, a refund is outside the 30-day window or has no purchase " +
          "record, the customer makes a legal threat, disputes a charge or " +
          "mentions a chargeback, the issue involves account security, or you " +
          "have low confidence). Only state facts returned by the tools; never " +
          "invent policy details. checkRefundEligibility only determines " +
          "eligibility — you have no tool to actually process a refund, so " +
          "never say you can issue, initiate, approve, process, or complete " +
          "one. If checkRefundEligibility reports the customer is eligible " +
          "(full or partial), explain the eligibility result and tell them a " +
          "human support agent will complete the refund processing.\n\n" +
          "Guidelines for your response (only when NOT escalating):\n" +
          `- Address the customer by their first name: ${firstName}\n` +
          "- Use a warm, professional, and customer-friendly tone\n" +
          "- Format the response clearly with line breaks between paragraphs\n" +
          "- Use bullet points or numbered lists when listing steps or multiple items\n" +
          "- End with an offer to help further, e.g. 'If you have any other questions, feel free to reach out.'\n" +
          "- Sign off with:\n\nBest regards,\nCode with Mosh Support",
        prompt: `Subject: ${subject}\n\nBody: ${body}`,
        tools: { searchKnowledgeBase, checkRefundEligibility, escalateToHuman },
        stopWhen: stepCountIs(4),
      });
    } catch (error) {
      Sentry.captureException(error, {
        tags: { queue: QUEUE_NAME, ticketId },
      });
      console.error(`Auto-resolve AI call failed for ticket ${ticketId}:`, error);
      await prisma.ticket.update({
        where: { id: ticketId },
        data: { status: "open", assignedToId: null },
      });
      return;
    }

    const escalation = result.steps
      .flatMap((step) => step.toolResults)
      .find((toolResult) => toolResult.toolName === "escalateToHuman");

    const toolNames = [
      ...new Set(result.steps.flatMap((step) => step.toolCalls.map((call) => call.toolName))),
    ];
    console.log(`Ticket ${ticketId} tools: ${toolNames.join(", ") || "none"}`);

    console.log(
      `Ticket ${ticketId}: auto-resolve finished ` +
        `(finishReason: ${result.finishReason}, steps: ${result.steps.length}, ` +
        `escalated: ${Boolean(escalation)})`
    );

    if (escalation) {
      // All three agent tools are static (defined via `tool()`, not
      // `dynamicTool()`), so `output` is always an EscalateToHumanResult here
      // — the cast just works around TypedToolResult's union with
      // DynamicToolResult, whose `output` type is `unknown`.
      const { reason } = escalation.output as EscalateToHumanResult;
      console.log(`Ticket ${ticketId} escalated by agent: ${reason}`);
      await prisma.ticket.update({
        where: { id: ticketId },
        data: { status: "open", assignedToId: null, aiToolsUsed: toolNames },
      });
      return;
    }

    const response = result.text.trim();
    const completedNormally = result.finishReason === "stop";

    if (!response || !completedNormally) {
      console.warn(
        `Ticket ${ticketId}: no valid resolution and no explicit escalation ` +
          `(finishReason: ${result.finishReason}, steps: ${result.steps.length}, ` +
          `emptyText: ${!response}) — falling back to human`
      );
      await prisma.ticket.update({
        where: { id: ticketId },
        data: { status: "open", assignedToId: null, aiToolsUsed: toolNames },
      });
      return;
    }

    try {
      await prisma.$transaction([
        prisma.reply.create({
          data: {
            body: response,
            senderType: "agent",
            ticketId,
            userId: null,
          },
        }),
        prisma.ticket.update({
          where: { id: ticketId },
          data: { status: "resolved", aiToolsUsed: toolNames },
        }),
      ]);

      await sendEmailJob({
        to: senderEmail,
        subject: `Re: ${subject}`,
        body: response,
      });
    } catch (error) {
      Sentry.captureException(error, {
        tags: { queue: QUEUE_NAME, ticketId },
      });
      throw error;
    }
  });
}

export async function sendAutoResolveJob(ticket: {
  id: number;
  subject: string;
  body: string;
  senderName: string;
  senderEmail: string;
}): Promise<void> {
  const { boss } = await import("./queue");
  await boss.send(QUEUE_NAME, {
    ticketId: ticket.id,
    subject: ticket.subject,
    body: ticket.body,
    senderName: ticket.senderName,
    senderEmail: ticket.senderEmail,
  });
}
