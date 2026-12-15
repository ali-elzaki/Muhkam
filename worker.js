export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
    try {
      const { prompt, parts, model, jsonMode } = await request.json();
      const targetModel = model || "gemini-2.5-flash";
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const reqParts = Array.isArray(parts) && parts.length ? parts : [{ text: prompt || "" }];
      const generationConfig = { temperature: 0.35 };
      if (jsonMode) generationConfig.responseMimeType = "application/json";
      const geminiRes = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: reqParts }], generationConfig })
      });
      const data = await geminiRes.text();
      return new Response(data, { status: geminiRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
  }
};
