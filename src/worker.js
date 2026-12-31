const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const id = () => crypto.randomUUID();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204 });

    if (url.pathname === "/api/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return json({ ok: true, assistant: "JARVIS", database: "connected" });
      } catch (error) {
        return json({ ok: false, assistant: "JARVIS", database: "disconnected", detail: "D1 schema or binding needs attention." }, 503);
      }
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      let body;
      try { body = await request.json(); }
      catch { return json({ error: "Please send valid JSON." }, 400); }

      const message = typeof body.message === "string" ? body.message.trim().slice(0, 8000) : "";
      if (!message) return json({ error: "Message is required." }, 400);

      const conversationId = typeof body.conversationId === "string" && body.conversationId.length < 80
        ? body.conversationId : id();

      try {
        const existing = await env.DB.prepare("SELECT id FROM conversations WHERE id = ?")
          .bind(conversationId).first();

        if (!existing) {
          await env.DB.prepare("INSERT INTO conversations (id, title) VALUES (?, ?)")
            .bind(conversationId, message.slice(0, 60)).run();
        }

        await env.DB.prepare(
          "INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, 'user', ?)"
        ).bind(id(), conversationId, message).run();

        await env.DB.prepare("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?")
          .bind(conversationId).run();

        // The provider is intentionally not faked. Connect a real provider using a Worker secret.
        const reply = "I'm online and your message has been saved. My AI engine still needs a provider connection before I can generate an intelligent response.";
        await env.DB.prepare(
          "INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, 'assistant', ?)"
        ).bind(id(), conversationId, reply).run();

        return json({ assistant: "JARVIS", reply, conversationId, providerConnected: false });
      } catch (error) {
        return json({ error: "The database is not ready yet. The D1 schema must be applied.", detail: error.message }, 503);
      }
    }

    if (url.pathname === "/api/conversations" && request.method === "GET") {
      try {
        const result = await env.DB.prepare(
          "SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 50"
        ).all();
        return json({ conversations: result.results || [] });
      } catch (error) {
        return json({ error: "D1 schema is not ready.", detail: error.message }, 503);
      }
    }

    if (url.pathname === "/api/memories" && request.method === "GET") {
      try {
        const result = await env.DB.prepare(
          "SELECT id, content, category, created_at FROM memories ORDER BY created_at DESC LIMIT 100"
        ).all();
        return json({ memories: result.results || [] });
      } catch (error) {
        return json({ error: "D1 schema is not ready.", detail: error.message }, 503);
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
        const memoryId = id();
        await env.DB.prepare(
          "INSERT INTO memories (id, content, category) VALUES (?, ?, ?)"
        ).bind(memoryId, content, category || "general").run();
        return json({ saved: true, id: memoryId });
      } catch (error) {
        return json({ error: "Could not save memory. Check the D1 schema.", detail: error.message }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
