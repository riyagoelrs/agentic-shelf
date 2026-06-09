# Agentic Shelf

Measure how often a brand is mentioned and recommended by AI models across a
panel of buyer-intent prompts. Runs the same prompts against Claude, OpenAI,
Gemini, and Perplexity (each with web search / grounding), parses the answers
for the brand vs. its competitors, and reports a per-model mention rate plus the
citations each model trusted.

## Stack

Next.js 16 · React 19 · Supabase (Postgres) · Anthropic / OpenAI / Gemini /
Perplexity APIs.

## Setup

1. **Install**
   ```bash
   npm install
   ```

2. **Configure env** — copy `.env.local.example` to `.env.local` and fill in:
   ```
   SUPABASE_URL=...
   SUPABASE_SERVICE_ROLE_KEY=...
   ANTHROPIC_API_KEY=     # add any subset; models without a key are skipped
   OPENAI_API_KEY=
   GEMINI_API_KEY=
   PERPLEXITY_API_KEY=
   ```
   > API keys are billed per-token and are **separate** from any ChatGPT/Claude
   > consumer subscription. Each provider's API account must be funded on its own.

3. **Create the database schema** — run `supabase-shelf.sql` in the Supabase SQL
   editor, then grant the service role access:
   ```sql
   GRANT ALL ON as_brands, as_prompts, as_runs, as_results TO service_role;
   ALTER TABLE as_brands  ENABLE ROW LEVEL SECURITY;
   ALTER TABLE as_prompts ENABLE ROW LEVEL SECURITY;
   ALTER TABLE as_runs    ENABLE ROW LEVEL SECURITY;
   ALTER TABLE as_results ENABLE ROW LEVEL SECURITY;
   CREATE POLICY service_role_all ON as_brands  TO service_role USING (true) WITH CHECK (true);
   CREATE POLICY service_role_all ON as_prompts TO service_role USING (true) WITH CHECK (true);
   CREATE POLICY service_role_all ON as_runs    TO service_role USING (true) WITH CHECK (true);
   CREATE POLICY service_role_all ON as_results TO service_role USING (true) WITH CHECK (true);
   ```

4. **Seed customer zero** (Indiya NYC + 25 prompts)
   ```bash
   npm run seed
   ```

5. **Run**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000 — it redirects to the `/shelf` dashboard. Pick a
   brand, toggle the models you have keys for, and click **Run panel**.

## Validate an API key cheaply

Before running a full panel, sanity-check a key with the cheapest model:
```bash
ANTHROPIC_API_KEY=sk-ant-... node test-key.mjs
```

## How it works

- `lib/shelf-runners.ts` — one runner per model; returns `{ mentioned, rank,
  competitors_mentioned, citations }` for a prompt.
- `app/api/shelf/runs` — fires a brand's whole prompt panel across the selected
  models and streams results into Supabase.
- `app/shelf/page.tsx` — dashboard: mention-rate cards, prompt grid, and a
  per-prompt drill-down showing which competitors won and what got cited.
