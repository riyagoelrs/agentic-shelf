import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { runClaude, runOpenAI, runGemini, runPerplexity } from "@/lib/shelf-runners";

// POST /api/shelf/runs  { brand_id, models? }
// Kicks off a measurement run for all prompts belonging to the brand.
export async function POST(req: NextRequest) {
  const { brand_id, models = ["claude", "openai", "gemini", "perplexity"] } = await req.json();
  if (!brand_id) return NextResponse.json({ error: "brand_id required" }, { status: 400 });

  // Load brand + prompts
  const { data: brand, error: bErr } = await supabase
    .from("as_brands")
    .select("*")
    .eq("id", brand_id)
    .single();
  if (bErr || !brand) return NextResponse.json({ error: "Brand not found" }, { status: 404 });

  const { data: prompts, error: pErr } = await supabase
    .from("as_prompts")
    .select("id, text")
    .eq("brand_id", brand_id);
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

  const aliases: string[] = brand.aliases ?? [brand.name];
  const competitors: string[] = brand.competitors ?? [];

  // Create the run record
  const { data: run, error: rErr } = await supabase
    .from("as_runs")
    .insert({
      brand_id,
      status: "running",
      models,
      prompt_count: prompts?.length ?? 0,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (rErr || !run) return NextResponse.json({ error: rErr?.message }, { status: 500 });

  const apiKeys = {
    claude: process.env.ANTHROPIC_API_KEY ?? "",
    openai: process.env.OPENAI_API_KEY ?? "",
    gemini: process.env.GEMINI_API_KEY ?? "",
    perplexity: process.env.PERPLEXITY_API_KEY ?? "",
  };

  const runners: Record<string, (p: string, a: string[], c: string[], k: string) => Promise<import("@/lib/shelf-runners").RunResult>> = {
    claude: runClaude,
    openai: runOpenAI,
    gemini: runGemini,
    perplexity: runPerplexity,
  };

  // Run all prompts × models — fire-and-forget, stream results into DB
  (async () => {
    try {
      const tasks = (prompts ?? []).flatMap((prompt) =>
        models
          .filter((m: string) => apiKeys[m as keyof typeof apiKeys])
          .map(async (model: string) => {
            const result = await runners[model](
              prompt.text,
              aliases,
              competitors,
              apiKeys[model as keyof typeof apiKeys]
            );
            await supabase.from("as_results").insert({
              run_id: run.id,
              prompt_id: prompt.id,
              model: result.model,
              raw_response: result.raw_response,
              mentioned: result.mentioned,
              rank: result.rank,
              competitors_mentioned: result.competitors_mentioned,
              citations: result.citations,
              error: result.error ?? null,
            });
          })
      );

      await Promise.allSettled(tasks);
      await supabase
        .from("as_runs")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", run.id);
    } catch {
      await supabase.from("as_runs").update({ status: "failed" }).eq("id", run.id);
    }
  })();

  return NextResponse.json({ run_id: run.id, status: "running", prompt_count: prompts?.length ?? 0, models });
}

// GET /api/shelf/runs?brand_id=...
export async function GET(req: NextRequest) {
  const brand_id = req.nextUrl.searchParams.get("brand_id");
  if (!brand_id) return NextResponse.json({ error: "brand_id required" }, { status: 400 });

  const { data, error } = await supabase
    .from("as_runs")
    .select("*")
    .eq("brand_id", brand_id)
    .order("started_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
