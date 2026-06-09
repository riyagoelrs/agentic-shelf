// test-key.mjs  →  run with:  ANTHROPIC_API_KEY=sk-ant-... node test-key.mjs
// Quick sanity check that an Anthropic API key is valid AND funded before
// running the full Agentic Shelf panel. Uses the cheapest model + 1 token.
const res = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "x-api-key": process.env.ANTHROPIC_API_KEY,
    "anthropic-version": "2023-06-01",
    "content-type": "application/json",
  },
  body: JSON.stringify({
    model: "claude-haiku-4-5-20251001", // cheapest model — use it for testing
    max_tokens: 64,
    messages: [{ role: "user", content: "Reply with exactly: key works" }],
  }),
});

if (!res.ok) {
  console.error(`FAILED ${res.status}:`, await res.text());
  process.exit(1);
}
const data = await res.json();
console.log("SUCCESS:", data.content[0].text);
