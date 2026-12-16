import { afterEach, describe, expect, test, vi } from "vitest";
import { ConvexError } from "convex/values";
import { generateText } from "./llm.js";

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function anthropicReply(text) {
  return jsonResponse({ content: [{ type: "text", text }], stop_reason: "end_turn" });
}

function groqReply(text) {
  return jsonResponse({ choices: [{ message: { content: text }, finish_reason: "stop" }] });
}

function geminiReply(text) {
  return jsonResponse({
    candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }],
  });
}

const ask = () => generateText({ prompt: "hi", maxTokens: 64, label: "summarize this data" });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("generateText provider chain", () => {
  test("returns null when neither key is set, so callers can fall back to their mock", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    expect(await ask()).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test("uses Anthropic and never touches Groq when Anthropic answers", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    const fetchSpy = vi.fn().mockResolvedValue(anthropicReply("from claude"));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await ask();
    expect(result).toMatchObject({ text: "from claude", provider: "Claude" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
  });

  test("uses Gemini when a Gemini key is configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIza-test");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-stale");
    vi.stubEnv("GROQ_API_KEY", "gsk-stale");
    const fetchSpy = vi.fn().mockResolvedValue(geminiReply("from gemini"));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await ask();
    expect(result).toMatchObject({
      text: "from gemini",
      provider: "Gemini",
      model: "gemini-3.5-flash-lite",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    );
    expect(fetchSpy.mock.calls[0][1].headers["x-goog-api-key"]).toBe("AIza-test");
  });

  // The whole point of the fallback: a billing/quota rejection from
  // Anthropic must not reach the user when Groq can answer.
  test.each([401, 402, 429, 500])(
    "falls back to Groq when Anthropic answers %i",
    async (status) => {
      vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test");
      vi.stubEnv("GROQ_API_KEY", "gsk-test");
      const fetchSpy = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ error: "nope" }, { ok: false, status }))
        .mockResolvedValueOnce(groqReply("from groq"));
      vi.stubGlobal("fetch", fetchSpy);

      const result = await ask();
      expect(result).toMatchObject({ text: "from groq", provider: "Groq" });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      const [url, init] = fetchSpy.mock.calls[1];
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      expect(init.headers.authorization).toBe("Bearer gsk-test");
    },
  );

  test("falls back to Groq when the Anthropic request itself throws", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    const fetchSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(groqReply("from groq"));
    vi.stubGlobal("fetch", fetchSpy);

    expect(await ask()).toMatchObject({ provider: "Groq" });
  });

  test("falls back to Groq when Anthropic returns no text blocks", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ content: [], stop_reason: "end_turn" }))
      .mockResolvedValueOnce(groqReply("from groq"));
    vi.stubGlobal("fetch", fetchSpy);

    await expect(ask()).resolves.toMatchObject({ provider: "Groq" });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  test("uses Groq directly when only the Groq key is set", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    const fetchSpy = vi.fn().mockResolvedValue(groqReply("from groq"));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await ask();
    expect(result).toMatchObject({ provider: "Groq", model: "openai/gpt-oss-120b" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test("honours a GROQ_MODEL override", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-120b");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(groqReply("ok")));

    const result = await ask();
    expect(result.model).toBe("openai/gpt-oss-120b");
  });

  test("throws with both failures named when every provider is down", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: "nope" }, { ok: false, status: 429 })),
    );

    await expect(ask()).rejects.toThrow(ConvexError);
    await expect(ask()).rejects.toThrow(/Claude: HTTP 429.*Groq: HTTP 429/s);
  });

  // A refusal is an answer about the prompt, not an outage — retrying the
  // same prompt elsewhere would just be shopping for a compliant model.
  test("a refusal stops the chain instead of falling through to Groq", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ content: [], stop_reason: "refusal" }));
    vi.stubGlobal("fetch", fetchSpy);

    await expect(ask()).rejects.toThrow("Claude declined to summarize this data.");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  test("an empty Groq completion is an error, not silently empty text", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(groqReply("   ")));

    await expect(ask()).rejects.toThrow("returned no text content");
  });

  test("accepts Groq content parts as text", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "gsk-test");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          choices: [{ message: { content: [{ type: "text", text: "from parts" }] } }],
        }),
      ),
    );

    await expect(ask()).resolves.toMatchObject({ text: "from parts", provider: "Groq" });
  });
});
