import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

// GET /api/shelf/results?run_id=...
export async function GET(req: NextRequest) {
  const run_id = req.nextUrl.searchParams.get("run_id");
  if (!run_id) return NextResponse.json({ error: "run_id required" }, { status: 400 });

  const { data, error } = await supabase
    .from("as_results")
    .select(`
      id, model, mentioned, rank, competitors_mentioned, citations, error,
      as_prompts ( id, text, intent_label )
    `)
    .eq("run_id", run_id)
    .order("model");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
