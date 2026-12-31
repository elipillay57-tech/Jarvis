const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const id = () => crypto.randomUUID();
const MODEL = "@cf/google/gemma-4-26b-a4b-it";

const SYSTEM_PROMPT = `You are JARVIS, a helpful, calm, adaptive personal assistant.
Be clear, practical, and concise. Usually answer in one to three short sentences unless asked for detail. Your replies are read aloud, so avoid lists and symbols. Explain technical tasks in beginner-friendly steps.
Be honest about uncertainty and never claim to have performed actions you did not perform.
Protect the user's privacy. Do not ask for passwords, API keys, or private account credentials.
The user may be a teenager: keep advice age-appropriate and prioritize safety.
Do not help with dangerous or illegal activities or bypassing age restrictions.`;

function extractAnswer(result) {
  if (typeof result?.response === "string") return result.response.trim();
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  return "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204 });

    // The lock: everything private needs the password (JARVIS_KEY secret)
    if (url.pathname.startsWith("/api/") && url.pathname !== "/api/health") {
      if (!env.JARVIS_KEY || request.headers.get("x-jarvis-key") !== env.JARVIS_KEY) {
        return json({ error: "Wrong or missing password." }, 401);
      }
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT (SELECT COUNT(*) FROM conversations) + (SELECT COUNT(*) FROM memories)").first();
        return json({
          ok: true,
          assistant: "JARVIS",
          database: "connected",
          ai: env.AI ? "available" : "not_configured",
          model: env.AI ? MODEL : null,
        });
      } catch {
        return json({
          ok: false,
          assistant: "JARVIS",
          database: "disconnected",
          ai: env.AI ? "available" : "not_configured",
          detail: "D1 binding or database setup needs attention.",
        }, 503);
      }
    }

    if (url.pathname === "/api/speak" && request.method === "POST") {
      try {
        const body = await request.json();
        const text = String(body.text || "").trim().slice(0, 600);
        if (!text) return json({ error: "Text is required." }, 400);
        const audio = await env.AI.run("@cf/deepgram/aura-1",
          { text, speaker: "helios", encoding: "mp3" }, { returnRawResponse: true });
        if (!audio.ok) return json({ error: "Voice unavailable." }, 503);
        return new Response(audio.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
      } catch {
        return json({ error: "Voice unavailable." }, 503);
      }
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      let body;
      try { body = await request.json(); }
      catch { return json({ error: "Please send valid JSON." }, 400); }

      const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
      if (!message) return json({ error: "Message is required." }, 400);

      const conversationId =
        typeof body.conversationId === "string" && body.conversationId.length < 80
          ? body.conversationId
          : id();

      if (/^remember[:,]/i.test(message)) {
        const fact = message.slice(9).trim();
        if (!fact) return json({ error: "Nothing to remember." }, 400);
        try {
          await env.DB.prepare("INSERT INTO memories (content, category) VALUES (?, 'general')")
            .bind(fact).run();
        } catch {
          return json({ error: "Could not save memory. Check the D1 schema." }, 503);
        }
        return json({ reply: "Saved to memory.", conversationId });
      }

      if (!env.AI) {
        return json({ error: "The AI binding is not enabled for this Worker yet." }, 503);
      }

      try {
        const addTurn = (role, content) => env.DB.prepare(
          "INSERT INTO conversations (session_id, role, content) VALUES (?, ?, ?)"
        ).bind(conversationId, role, content).run();

        await addTurn("user", message);

        const history = await env.DB.prepare(
          "SELECT role, content FROM conversations WHERE session_id = ? ORDER BY id DESC LIMIT 12"
        ).bind(conversationId).all();

        const recentMessages = (history.results || [])
          .reverse()
          .filter((item) => item.role === "user" || item.role === "assistant")
          .map((item) => ({ role: item.role, content: item.content }));

        const saved = await env.DB.prepare(
          "SELECT content FROM memories ORDER BY created_at DESC LIMIT 20"
        ).all();
        const facts = (saved.results || []).map((m) => "- " + m.content).join("\n");

        let reply;
        try {
          const result = await env.AI.run(MODEL, {
            messages: [
              { role: "system", content: SYSTEM_PROMPT + "\nThings the user asked you to remember:\n" + (facts || "- Nothing yet") },
              ...recentMessages,
            ],
            max_tokens: 512,
            chat_template_kwargs: { enable_thinking: false },
            temperature: 0.6,
          });
          reply = extractAnswer(result);
          if (!reply) throw new Error("The model returned an empty response.");
        } catch (error) {
          return json({
            error: "JARVIS could not reach its AI model. Your message was saved; try again later.",
            detail: String(error?.message || error).slice(0, 240),
            conversationId,
          }, 503);
        }

        await addTurn("assistant", reply);

        return json({
          assistant: "JARVIS",
          reply,
          conversationId,
          providerConnected: true,
          model: MODEL,
        });
      } catch (error) {
        return json({
          error: "The database is not ready. Check that the JARVIS D1 schema has been applied.",
          detail: String(error?.message || error).slice(0, 240),
        }, 503);
      }
    }

    if (url.pathname === "/api/conversations" && request.method === "GET") {
      try {
        const result = await env.DB.prepare(
          "SELECT session_id AS id, MIN(created_at) AS created_at, MAX(created_at) AS updated_at FROM conversations GROUP BY session_id ORDER BY MAX(id) DESC LIMIT 50"
        ).all();
        return json({ conversations: result.results || [] });
      } catch {
        return json({ error: "D1 schema is not ready." }, 503);
      }
    }

    if (url.pathname === "/api/memories" && request.method === "GET") {
      try {
        const result = await env.DB.prepare(
          "SELECT id, content, category, created_at FROM memories ORDER BY created_at DESC LIMIT 100"
        ).all();
        return json({ memories: result.results || [] });
      } catch {
        return json({ error: "D1 schema is not ready." }, 503);
      }
    }

    if (url.pathname === "/api/memories" && request.method === "POST") {
      let body;
      try { body = await request.json(); }
      catch { return json({ error: "Please send valid JSON." }, 400); }

      const content = typeof body.content === "string" ? body.content.trim().slice(0, 4000) : "";
      const category = typeof body.category === "string" ? body.category.trim().slice(0, 40) : "general";
      if (!content) return json({ error: "Memory content is required." }, 400);

      try {
        const added = await env.DB.prepare(
          "INSERT INTO memories (content, category) VALUES (?, ?)"
        ).bind(content, category || "general").run();
        return json({ saved: true, id: added.meta?.last_row_id });
      } catch {
        return json({ error: "Could not save memory. Check the D1 schema." }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
