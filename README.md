# JARVIS

A voice-first personal AI dashboard built with a Cloudflare Worker, Workers AI, and D1.

## Included
- Electric-blue web interface
- Browser speech recognition and speech synthesis where supported
- Cloudflare Worker API
- Workers AI model connection using the Cloudflare AI binding
- D1 storage for conversations, messages, and user-approved memories
- No API keys or private credentials committed to this repository

## Cloudflare setup
1. Ensure the D1 database named `jarvis-db` exists and its ID matches `wrangler.toml`.
2. Apply `schema.sql` to the D1 database if it has not already been applied.
3. Enable the Workers AI binding named `AI` (declared in `wrangler.toml`).
4. Deploy the Worker with `npx wrangler deploy`.
5. Open the deployed Worker URL and check `/api/health`.

## AI model and free usage
JARVIS currently uses `@cf/google/gemma-4-26b-a4b-it` through Cloudflare Workers AI. Cloudflare documents a free allocation of 10,000 Neurons per day on the Workers Free plan. Once that free allocation is exhausted, requests stop on the Free plan; do not upgrade or add billing unless an account owner has reviewed and approved the cost. Availability and quotas can change.

## Privacy and control
Conversation messages are stored in D1 so the assistant can use recent conversation context. Memories are stored only when explicitly saved through the memory endpoint. Computer monitoring and external account actions are not enabled. They require separate, visible permissions and controls.

Never place API keys, passwords, or other secrets in browser code or commit them to GitHub.
