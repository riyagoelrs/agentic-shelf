// Runs a single prompt against one model and returns structured mention data.
// All four runners use web search / retrieval so responses reflect live corpus.

export interface RunResult {
  model: "claude" | "openai" | "gemini" | "perplexity";
  raw_response: string;
  mentioned: boolean;
  rank: number | null;
  competitors_mentioned: string[];
  citations: string[];
  error?: string;
}

function detectMention(text: string, aliases: string[]): boolean {
  const lower = text.toLowerCase();
  return aliases.some((a) => lower.includes(a.toLowerCase()));
}

function detectRank(text: string, aliases: string[]): number | null {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (aliases.some((a) => line.toLowerCase().includes(a.toLowerCase()))) {
      // look for a leading number like "1." or "1)" or "#1"
      const m = line.match(/^[\s#]*(\d+)[.)]/);
      if (m) return parseInt(m[1], 10);
      // fall back to line position in numbered context
      return i + 1;
    }
  }
  return null;
}

function detectCompetitors(text: string, competitors: string[]): string[] {
  const lower = text.toLowerCase();
  return competitors.filter((c) => lower.includes(c.toLowerCase()));
}

function extractCitations(text: string): string[] {
  // pull URLs from markdown links or bare https:// references
  const urls: string[] = [];
  const mdLinks = [...text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g)];
  for (const m of mdLinks) urls.push(m[2]);
  const bare = [...text.matchAll(/(?<![(\[])https?:\/\/[^\s)\]"']+/g)];
  for (const m of bare) urls.push(m[0]);
  return [...new Set(urls)].slice(0, 10);
}

// ── Claude (Anthropic) with web search tool ──────────────────────────────────

export async function runClaude(
  prompt: string,
  aliases: string[],
  competitors: string[],
  apiKey: string
): Promise<RunResult> {
  try {
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    const client = new Anthropic({ apiKey });

    const resp = await client.messages.create({
      model: "claude-opus-4-5",
      max_tokens: 1024,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tools: [{ type: "web_search_20250305", name: "web_search" }] as any,
      messages: [{ role: "user", content: prompt }],
      stream: false,
    });

    // collect all text blocks (web_search results come back inline)
    let raw = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const block of (resp as any).content) {
      if (block.type === "text") raw += block.text;
    }

    return {
      model: "claude",
      raw_response: raw,
      mentioned: detectMention(raw, aliases),
      rank: detectRank(raw, aliases),
      competitors_mentioned: detectCompetitors(raw, competitors),
      citations: extractCitations(raw),
    };
  } catch (e) {
    return { model: "claude", raw_response: "", mentioned: false, rank: null, competitors_mentioned: [], citations: [], error: String(e) };
  }
}

// ── OpenAI with web search ───────────────────────────────────────────────────

export async function runOpenAI(
  prompt: string,
  aliases: string[],
  competitors: string[],
  apiKey: string
): Promise<RunResult> {
  try {
    const OpenAI = (await import("openai")).default;
    const client = new OpenAI({ apiKey });

    const resp = await client.responses.create({
      model: "gpt-4o",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tools: [{ type: "web_search_preview" }] as any,
      input: prompt,
      stream: false,
    });

    let raw = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const item of (resp as any).output) {
      if (item.type === "message") {
        for (const block of item.content) {
          if (block.type === "output_text") raw += block.text;
        }
      }
    }

    return {
      model: "openai",
      raw_response: raw,
      mentioned: detectMention(raw, aliases),
      rank: detectRank(raw, aliases),
      competitors_mentioned: detectCompetitors(raw, competitors),
      citations: extractCitations(raw),
    };
  } catch (e) {
    return { model: "openai", raw_response: "", mentioned: false, rank: null, competitors_mentioned: [], citations: [], error: String(e) };
  }
}

// ── Gemini with Google Search grounding ──────────────────────────────────────

export async function runGemini(
  prompt: string,
  aliases: string[],
  competitors: string[],
  apiKey: string
): Promise<RunResult> {
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ googleSearch: {} }],
        }),
      }
    );

    if (!resp.ok) {
      const err = await resp.text();
      throw new Error(`Gemini ${resp.status}: ${err}`);
    }

    const data = await resp.json();
    const raw: string =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";

    const groundingMeta = data?.candidates?.[0]?.groundingMetadata;
    const citations: string[] = [];
    if (groundingMeta?.groundingChunks) {
      for (const chunk of groundingMeta.groundingChunks) {
        if (chunk?.web?.uri) citations.push(chunk.web.uri);
      }
    }
    citations.push(...extractCitations(raw));

    return {
      model: "gemini",
      raw_response: raw,
      mentioned: detectMention(raw, aliases),
      rank: detectRank(raw, aliases),
      competitors_mentioned: detectCompetitors(raw, competitors),
      citations: [...new Set(citations)].slice(0, 10),
    };
  } catch (e) {
    return { model: "gemini", raw_response: "", mentioned: false, rank: null, competitors_mentioned: [], citations: [], error: String(e) };
  }
}

// ── Perplexity (OpenAI-compatible) ───────────────────────────────────────────

export async function runPerplexity(
  prompt: string,
  aliases: string[],
  competitors: string[],
  apiKey: string
): Promise<RunResult> {
  try {
    const resp = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "sonar",
        messages: [{ role: "user", content: prompt }],
        search_recency_filter: "month",
      }),
    });

    if (!resp.ok) {
      const err = await resp.text();
      throw new Error(`Perplexity ${resp.status}: ${err}`);
    }

    const data = await resp.json();
    const raw: string = data?.choices?.[0]?.message?.content ?? "";
    const citations: string[] = data?.citations ?? [];

    return {
      model: "perplexity",
      raw_response: raw,
      mentioned: detectMention(raw, aliases),
      rank: detectRank(raw, aliases),
      competitors_mentioned: detectCompetitors(raw, competitors),
      citations: [...new Set([...citations, ...extractCitations(raw)])].slice(0, 10),
    };
  } catch (e) {
    return { model: "perplexity", raw_response: "", mentioned: false, rank: null, competitors_mentioned: [], citations: [], error: String(e) };
  }
}
