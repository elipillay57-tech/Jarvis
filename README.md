# JARVIS

A voice-first personal AI dashboard, built around a Cloudflare Worker and D1.

## Current starter
- Electric-blue web interface
- Browser speech recognition and speech synthesis where supported
- Worker API with a health check and chat endpoint
- D1 schema for conversations, messages, and user-approved memories
- No API keys or private credentials committed to this repository

## Setup
1. Create a Cloudflare D1 database named `jarvis-db`.
2. Run `schema.sql` against that database.
3. Copy the database ID into `wrangler.toml`.
4. Deploy with Wrangler: `npx wrangler deploy`.
5. Open the deployed Worker URL.

## AI provider connection
The chat endpoint is structured for a server-side model provider. Add credentials only as Cloudflare Worker secrets; never put keys in browser code or commit them to GitHub. The starter returns a clear setup message until a provider is configured.

## Privacy and control
Memory is stored only when the user explicitly saves it. Computer monitoring and external account actions are not enabled in this starter. They require separate, visible permissions and controls.
