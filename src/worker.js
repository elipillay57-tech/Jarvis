const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({ ok: true, assistant: "JARVIS", database: Boolean(env.DB) });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Please send valid JSON." }, 400);
      }

      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message) return json({ error: "Message is required." }, 400);

      // Model-provider integration will be added after a provider and secret are chosen.
      return json({
        assistant: "JARVIS",
        reply: "I'm online. My AI provider hasn't been connected yet, so I can't generate a full answer. The next step is connecting a provider securely on the server.",
        providerConnected: false,
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Not found." }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
