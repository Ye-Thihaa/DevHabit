import { ConvexError } from "convex/values";

// One place for every LLM call in the app, so the two AI features
// (weekly summary, burnout assessment) share the same provider chain
// instead of each hard-coding Anthropic.
//
// Order: Gemini when its key is set, otherwise Anthropic first when its key is set,
// then Groq as the fallback, and
// no provider at all if neither key is configured — callers handle that
// last case by returning their own mock text, exactly as before.
//
// The Anthropic-to-Groq fallback is for billing/quota outages. Gemini is
// intentionally exclusive when configured, so a stale secondary key cannot
// unexpectedly receive the user's prompt.

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_MODEL = "claude-opus-5";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// llama-3.3-70b-versatile was deprecated by Groq for free/dev-tier accounts
// on 2026-06-17; this is their recommended replacement. Override with the
// GROQ_MODEL env var if Groq deprecates this one too — no redeploy needed.
const GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";

// Thrown when a provider couldn't answer for reasons that have nothing to
// do with the prompt — the next provider in the chain gets a turn.
class ProviderUnavailable extends Error {
  constructor(provider, detail) {
    super(`${provider}: ${detail}`);
    this.provider = provider;
    this.detail = detail;
  }
}

function extractTextContent(content) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
      if (typeof part === "string") return part;
      return typeof part?.text === "string" ? part.text : "";
    })
    .join("")
    .trim();
}

async function callAnthropic({ apiKey, prompt, maxTokens, label }) {
  let response;
  try {
    response = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: maxTokens,
        output_config: { effort: "low" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
  } catch (err) {
    throw new ProviderUnavailable("Claude", `request failed (${err.message})`);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new ProviderUnavailable("Claude", `HTTP ${response.status} — ${text.slice(0, 300)}`);
  }

  const data = await response.json();
  if (data.stop_reason === "refusal") {
    throw new ConvexError(`Claude declined to ${label}.`);
  }

  const text = extractTextContent(
    data.content?.filter((block) => block.type === "text").map((block) => block.text),
  );
  if (!text) {
    throw new ProviderUnavailable("Claude", "returned no text content");
  }
  return { text, provider: "Claude", model: ANTHROPIC_MODEL };
}

async function callGemini({ apiKey, prompt, maxTokens, label }) {
  const model = process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;
  let response;
  try {
    response = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens },
      }),
    });
  } catch (err) {
    throw new ProviderUnavailable("Gemini", `request failed (${err.message})`);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new ProviderUnavailable("Gemini", `HTTP ${response.status} — ${text.slice(0, 300)}`);
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === "SAFETY" || candidate?.finishReason === "RECITATION") {
    throw new ConvexError(`Gemini declined to ${label}.`);
  }

  const text = extractTextContent(candidate?.content?.parts);
  if (!text) {
    throw new ProviderUnavailable("Gemini", "returned no text content");
  }
  return { text, provider: "Gemini", model };
}

async function callGroq({ apiKey, prompt, maxTokens, label }) {
  const model = process.env.GROQ_MODEL || GROQ_DEFAULT_MODEL;
  let response;
  try {
    response = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        messages: [{ role: "user", content: prompt }],
      }),
    });
  } catch (err) {
    throw new ProviderUnavailable("Groq", `request failed (${err.message})`);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new ProviderUnavailable("Groq", `HTTP ${response.status} — ${text.slice(0, 300)}`);
  }

  const data = await response.json();
  const choice = data.choices?.[0];
  // Groq exposes a refusal as an OpenAI-style finish_reason rather than a
  // dedicated stop_reason.
  if (choice?.finish_reason === "content_filter") {
    throw new ConvexError(`The model declined to ${label}.`);
  }

  const text = extractTextContent(choice?.message?.content);
  if (!text) {
    throw new ProviderUnavailable("Groq", "returned no text content");
  }
  return { text, provider: "Groq", model };
}

// Returns { text, provider, model }, or null when no provider is
// configured at all — the caller's cue to return its mock.
export async function generateText({ prompt, maxTokens, label }) {
  const chain = [];
  // When Gemini is configured, it is the explicit provider choice. Do not
  // silently fall through to stale Anthropic/Groq credentials if it fails.
  if (process.env.GEMINI_API_KEY) {
    chain.push(() => callGemini({ apiKey: process.env.GEMINI_API_KEY, prompt, maxTokens, label }));
  } else if (process.env.ANTHROPIC_API_KEY) {
    chain.push(() =>
      callAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY, prompt, maxTokens, label }),
    );
    if (process.env.GROQ_API_KEY) {
      chain.push(() => callGroq({ apiKey: process.env.GROQ_API_KEY, prompt, maxTokens, label }));
    }
  } else if (process.env.GROQ_API_KEY) {
    chain.push(() => callGroq({ apiKey: process.env.GROQ_API_KEY, prompt, maxTokens, label }));
  }
  if (chain.length === 0) {
    return null;
  }

  const outages = [];
  for (const [index, call] of chain.entries()) {
    try {
      return await call();
    } catch (err) {
      if (!(err instanceof ProviderUnavailable)) {
        throw err;
      }
      outages.push(err.message);
      if (index === chain.length - 1) {
        throw new ConvexError(`Every AI provider failed. ${outages.join(" | ")}`);
      }
      // Otherwise fall through to the next provider.
    }
  }
}
