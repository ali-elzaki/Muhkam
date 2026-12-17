/**
 * Cloudflare Worker Proxy for Muhkam / The Wolf Academy
 * URL: https://shiny-bar-2f21.alihani8131.workers.dev
 *
 * أضف واحداً أو أكثر من هذه الأسرار في:
 * Cloudflare Dashboard -> Workers & Pages -> (اسم الووركر) -> Settings -> Variables and Secrets
 *   - GROQ_API_KEY         (موصى به جداً: سريع ومجاني عبر console.groq.com)
 *   - GEMINI_API_KEY       (من Google AI Studio: aistudio.google.com/apikey)
 *   - OPENROUTER_API_KEY   (اختياري: من openrouter.ai/keys)
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function normalizePrompt(body) {
  if (!body || typeof body !== "object") {
    return { text: String(body || ""), images: [], parts: [] };
  }
  const images = [];
  if (Array.isArray(body.images)) {
    for (const img of body.images) {
      if (img && img.data) {
        images.push({
          mime_type: img.mimeType || img.mime_type || "image/jpeg",
          data: img.data,
        });
      }
    }
  }
  let parts = [];
  if (Array.isArray(body.parts)) {
    parts = body.parts;
  } else if (Array.isArray(body.contents) && body.contents[0]?.parts) {
    parts = body.contents[0].parts;
  } else {
    const txt = body.prompt || body.message || body.text || "";
    if (txt) parts.push({ text: String(txt) });
    for (const img of images) parts.push({ inline_data: img });
  }
  const textChunks = [];
  for (const p of parts) {
    if (p && typeof p.text === "string") textChunks.push(p.text);
    if (p && p.inline_data && p.inline_data.data) {
      images.push({
        mime_type: p.inline_data.mime_type || "image/jpeg",
        data: p.inline_data.data,
      });
    }
  }
  return { text: textChunks.join("\n\n").trim(), images, parts };
}

async function callGroq(apiKey, model, promptText, jsonMode) {
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const useModel = (model && !model.includes("gemini") && !model.includes("/"))
    ? model
    : "llama-3.3-70b-versatile";
  const payload = {
    model: useModel,
    messages: [{ role: "user", content: promptText }],
    temperature: 0.35,
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
  };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Groq HTTP ${res.status}`);
  const text = (data?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("Groq returned empty response");
  return { provider: "groq", model: useModel, text };
}

async function callGemini(apiKey, model, parts, jsonMode) {
  const cleanModel = (model && model.startsWith("gemini"))
    ? model.replace(/^models\//, "")
    : "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const payload = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.35,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p?.text || "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned empty response");
  return { provider: "gemini", model: cleanModel, text };
}

async function callOpenRouter(apiKey, model, promptText, images, jsonMode) {
  const url = "https://openrouter.ai/api/v1/chat/completions";
  const useModel = (model && model.includes("/")) ? model : "openrouter/free";
  const content = [];
  if (promptText) content.push({ type: "text", text: promptText });
  for (const img of images) {
    content.push({
      type: "image_url",
      image_url: { url: `data:${img.mime_type};base64,${img.data}` },
    });
  }
  const payload = {
    model: useModel,
    messages: [{ role: "user", content: images.length ? content : promptText }],
    temperature: 0.35,
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
  };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `OpenRouter HTTP ${res.status}`);
  const text = (data?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("OpenRouter returned empty response");
  return { provider: "openrouter", model: useModel, text };
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === "GET") {
      return jsonResponse({
        ok: true,
        service: "Muhkam AI Worker Proxy",
        configured: {
          groq: Boolean(env.GROQ_API_KEY),
          gemini: Boolean(env.GEMINI_API_KEY),
          openrouter: Boolean(env.OPENROUTER_API_KEY),
        },
      });
    }

    if (request.method !== "POST") {
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
    }

    try {
      const body = await request.json();
      const jsonMode = body.jsonMode === true;
      const requestedModel = String(body.model || "auto").trim();
      const { text, images, parts } = normalizePrompt(body);

      if (!parts.length && !text) {
        return jsonResponse({ ok: false, error: "Empty prompt/parts" }, 400);
      }

      const errors = [];

      // إذا طلب المستخدم مزوّد محدد نجرّبه أولاً، وإلا نبدأ بـ Groq ثم Gemini ثم OpenRouter
      const order = requestedModel.startsWith("gemini")
        ? ["gemini", "groq", "openrouter"]
        : requestedModel.includes("/")
          ? ["openrouter", "groq", "gemini"]
          : ["groq", "gemini", "openrouter"];

      for (const provider of order) {
        if (provider === "groq" && env.GROQ_API_KEY && !images.length) {
          try {
            const r = await callGroq(env.GROQ_API_KEY, requestedModel, text, jsonMode);
            return jsonResponse({ ok: true, ...r });
          } catch (e) { errors.push(`groq: ${e.message}`); }
        }
        if (provider === "gemini" && env.GEMINI_API_KEY) {
          try {
            const r = await callGemini(env.GEMINI_API_KEY, requestedModel, parts, jsonMode);
            return jsonResponse({ ok: true, ...r });
          } catch (e) { errors.push(`gemini: ${e.message}`); }
        }
        if (provider === "openrouter" && env.OPENROUTER_API_KEY) {
          try {
            const r = await callOpenRouter(env.OPENROUTER_API_KEY, requestedModel, text, images, jsonMode);
            return jsonResponse({ ok: true, ...r });
          } catch (e) { errors.push(`openrouter: ${e.message}`); }
        }
      }

      return jsonResponse(
        {
          ok: false,
          error: errors.length
            ? errors.join(" | ")
            : "لا توجد مفاتيح API مضافة في Worker Secrets (أضف GROQ_API_KEY أو GEMINI_API_KEY أو OPENROUTER_API_KEY)",
        },
        502
      );
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || "Invalid JSON request" }, 400);
    }
  },
};
