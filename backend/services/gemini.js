const logger = require('../utils/logger');
const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

function getApiKey() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    const err = new Error("GEMINI_API_KEY is not configured.");
    err.code = "AI_NOT_CONFIGURED";
    throw err;
  }
  return key;
}

function baseHeaders(key) {
  return {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "x-goog-api-key": key,
  };
}

function extractOutputText(data) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const text = (data?.steps || [])
    .filter((step) => step?.type === "model_output")
    .flatMap((step) => Array.isArray(step?.content) ? step.content : [])
    .filter((item) => item?.type === "text")
    .map((item) => item?.text || "")
    .join("")
    .trim();

  return text;
}

async function askGemini({ prompt, systemInstruction }) {
  const key = getApiKey();
  const started = Date.now();
  logger.info("GEMINI", "Request started", { model: MODEL, mode: "standard" });

  const response = await fetch(API_URL, {
    method: "POST",
    headers: baseHeaders(key),
    body: JSON.stringify({
      model: MODEL,
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: "low",
      },
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(
      data?.error?.message || `Gemini request failed with HTTP ${response.status}.`
    );
    err.status = response.status;
    err.code = data?.error?.status || "AI_REQUEST_FAILED";
    throw err;
  }

  const answer = extractOutputText(data);
  if (!answer) {
    throw new Error("Gemini returned an empty response.");
  }

  logger.success("GEMINI", "Request completed", { model: MODEL, durationMs: Date.now() - started });
  return answer;
}

async function streamGemini({ prompt, systemInstruction, onText }) {
  const key = getApiKey();
  const started = Date.now();
  logger.info("GEMINI", "Streaming request started", { model: MODEL });

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      ...baseHeaders(key),
      Accept: "text/event-stream",
      "Cache-Control": "no-cache",
    },
    body: JSON.stringify({
      model: MODEL,
      input: prompt,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: "low",
      },
      stream: true,
    }),
  });

  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => ({}));
    const err = new Error(
      data?.error?.message || `Gemini streaming failed with HTTP ${response.status}.`
    );
    err.status = response.status;
    err.code = data?.error?.status || "AI_STREAM_FAILED";
    throw err;
  }

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let buffer = "";
  let completeText = "";

  const processEvent = async (eventText) => {
    const dataLine = eventText
      .split("\n")
      .find((line) => line.startsWith("data:"));

    if (!dataLine) return false;

    const raw = dataLine.slice(5).trim();
    if (!raw || raw === "[DONE]") return false;

    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return false;
    }

    if (event?.event_type === "step.delta" && event?.delta?.type === "text") {
      const text = event.delta.text || "";
      if (text) {
        completeText += text;
        await onText(text);
      }
    }

    if (event?.event_type === "interaction.completed") {
      if (!completeText && event?.interaction) {
        const fallback = extractOutputText(event.interaction);
        if (fallback) {
          completeText = fallback;
          await onText(fallback);
        }
      }
    }

    return false;
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || "";

    for (const eventText of events) {
      await processEvent(eventText);
    }
  }

  if (buffer.trim()) {
    await processEvent(buffer);
  }

  if (!completeText.trim()) {
    throw new Error("Gemini returned an empty streamed response.");
  }

  logger.success("GEMINI", "Streaming request completed", { model: MODEL, durationMs: Date.now() - started });
  return completeText.trim();
}

module.exports = { askGemini, streamGemini, MODEL };
