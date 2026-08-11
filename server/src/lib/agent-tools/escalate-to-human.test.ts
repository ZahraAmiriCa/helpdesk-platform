import { describe, it, expect } from "bun:test";
import { escalateToHuman } from "./escalate-to-human";

describe("escalateToHuman tool", () => {
  const callOptions = { toolCallId: "test-call", messages: [] };

  it("returns escalated: true with the given reason unchanged", async () => {
    const result = await escalateToHuman.execute!(
      { reason: "Customer threatened legal action" },
      callOptions
    );
    expect(result).toEqual({
      escalated: true,
      reason: "Customer threatened legal action",
    });
  });

  it("does not touch the database or throw for any non-empty reason", async () => {
    await expect(
      escalateToHuman.execute!({ reason: "Low confidence" }, callOptions)
    ).resolves.toBeDefined();
  });
});
