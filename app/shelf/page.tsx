"use client";

import { useEffect, useState, useCallback, Fragment } from "react";

type Brand = {
  id: string;
  name: string;
  category: string;
  competitors: string[];
  website: string;
};

type Run = {
  id: string;
  status: "running" | "completed" | "failed";
  started_at: string;
  completed_at: string | null;
  prompt_count: number;
  models: string[];
};

type Result = {
  id: string;
  model: string;
  mentioned: boolean;
  rank: number | null;
  competitors_mentioned: string[];
  citations: string[];
  error: string | null;
  as_prompts: { id: string; text: string; intent_label: string };
};

const MODEL_COLORS: Record<string, string> = {
  claude: "#d97706",
  openai: "#059669",
  gemini: "#6366f1",
  perplexity: "#0ea5e9",
};

const INTENT_COLORS: Record<string, string> = {
  category: "#8b5cf6",
  attribute: "#0ea5e9",
  use_case: "#10b981",
  comparison: "#f59e0b",
};

export default function ShelfPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [selectedRun, setSelectedRun] = useState<Run | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [activeModels, setActiveModels] = useState<string[]>(["claude", "openai", "gemini", "perplexity"]);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [pollInterval, setPollInterval] = useState<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetch("/api/shelf/brands")
      .then((r) => r.json())
      .then((data) => {
        setBrands(data);
        if (data.length > 0) setSelectedBrand(data[0]);
      });
  }, []);

  const loadRuns = useCallback(async (brandId: string) => {
    const r = await fetch(`/api/shelf/runs?brand_id=${brandId}`);
    const data: Run[] = await r.json();
    setRuns(data);
    if (data.length > 0 && !selectedRun) setSelectedRun(data[0]);
  }, [selectedRun]);

  useEffect(() => {
    if (selectedBrand) loadRuns(selectedBrand.id);
  }, [selectedBrand, loadRuns]);

  useEffect(() => {
    if (!selectedRun) return;
    setLoading(true);
    fetch(`/api/shelf/results?run_id=${selectedRun.id}`)
      .then((r) => r.json())
      .then((data) => { setResults(data); setLoading(false); });
  }, [selectedRun]);

  // poll while a run is in "running" state
  useEffect(() => {
    if (selectedRun?.status === "running") {
      const t = setInterval(async () => {
        if (!selectedBrand) return;
        const r = await fetch(`/api/shelf/runs?brand_id=${selectedBrand.id}`);
        const data: Run[] = await r.json();
        setRuns(data);
        const refreshed = data.find((x) => x.id === selectedRun.id);
        if (refreshed) setSelectedRun(refreshed);
        if (refreshed?.status !== "running") clearInterval(t);
      }, 4000);
      setPollInterval(t);
      return () => clearInterval(t);
    } else {
      if (pollInterval) clearInterval(pollInterval);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRun?.id, selectedRun?.status]);

  async function startRun() {
    if (!selectedBrand) return;
    setRunning(true);
    const r = await fetch("/api/shelf/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brand_id: selectedBrand.id, models: activeModels }),
    });
    const data = await r.json();
    setRunning(false);
    if (data.run_id) {
      await loadRuns(selectedBrand.id);
      const newRun: Run = { id: data.run_id, status: "running", started_at: new Date().toISOString(), completed_at: null, prompt_count: data.prompt_count, models: data.models };
      setSelectedRun(newRun);
    }
  }

  // ── derived stats ────────────────────────────────────────────────────────
  const models = [...new Set(results.map((r) => r.model))].sort();
  const prompts = [...new Map(results.map((r) => [r.as_prompts.id, r.as_prompts])).values()];

  function mentionRate(model: string) {
    const modelResults = results.filter((r) => r.model === model);
    if (!modelResults.length) return null;
    return Math.round((modelResults.filter((r) => r.mentioned).length / modelResults.length) * 100);
  }

  function resultFor(promptId: string, model: string) {
    return results.find((r) => r.as_prompts.id === promptId && r.model === model);
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", color: "var(--text)", fontFamily: "system-ui, sans-serif" }}>
      {/* Header */}
      <div style={{ background: "var(--sidebar)", padding: "16px 24px", display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ color: "#fff", fontWeight: 700, fontSize: 18 }}>Agentic Shelf</span>
        <span style={{ color: "var(--text-sidebar-muted)", fontSize: 13 }}>AI visibility measurement</span>
      </div>

      <div style={{ display: "flex", height: "calc(100vh - 57px)" }}>
        {/* Sidebar */}
        <div style={{ width: 240, background: "var(--surface)", borderRight: "1px solid var(--border)", padding: 16, display: "flex", flexDirection: "column", gap: 24, overflowY: "auto" }}>
          {/* Brand selector */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 8 }}>Brand</div>
            {brands.map((b) => (
              <button
                key={b.id}
                onClick={() => { setSelectedBrand(b); setSelectedRun(null); setResults([]); }}
                style={{
                  width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 6, border: "none", cursor: "pointer",
                  background: selectedBrand?.id === b.id ? "var(--accent-light)" : "transparent",
                  color: selectedBrand?.id === b.id ? "var(--accent)" : "var(--text)",
                  fontWeight: selectedBrand?.id === b.id ? 600 : 400, fontSize: 14,
                }}
              >
                {b.name}
              </button>
            ))}
          </div>

          {/* Model toggles */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 8 }}>Models</div>
            {["claude", "openai", "gemini", "perplexity"].map((m) => (
              <label key={m} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 2px", cursor: "pointer", fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={activeModels.includes(m)}
                  onChange={() => setActiveModels((prev) => prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m])}
                />
                <span style={{ color: MODEL_COLORS[m], fontWeight: 500 }}>{m}</span>
              </label>
            ))}
          </div>

          {/* Run history */}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 8 }}>Runs</div>
            {runs.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRun(r)}
                style={{
                  width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 6, border: "none", cursor: "pointer",
                  background: selectedRun?.id === r.id ? "var(--accent-light)" : "transparent",
                  marginBottom: 4,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: selectedRun?.id === r.id ? "var(--accent)" : "var(--text)" }}>
                  {new Date(r.started_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </div>
                <div style={{ fontSize: 11, color: r.status === "running" ? "#f59e0b" : r.status === "failed" ? "#ef4444" : "var(--text-muted)" }}>
                  {r.status === "running" ? "⏳ running…" : r.status === "failed" ? "✗ failed" : `✓ ${r.prompt_count} prompts`}
                </div>
              </button>
            ))}
          </div>

          {/* Run button */}
          <button
            onClick={startRun}
            disabled={running || !selectedBrand || activeModels.length === 0}
            style={{
              padding: "10px 0", borderRadius: 8, border: "none", cursor: "pointer",
              background: "var(--accent)", color: "#fff", fontWeight: 600, fontSize: 14,
              opacity: running || !selectedBrand ? 0.6 : 1,
            }}
          >
            {running ? "Starting…" : "Run panel"}
          </button>
        </div>

        {/* Main content */}
        <div style={{ flex: 1, overflowY: "auto", padding: 24 }}>
          {!selectedRun && (
            <div style={{ textAlign: "center", paddingTop: 80, color: "var(--text-muted)" }}>
              Select a brand and click <strong>Run panel</strong> to measure AI visibility.
            </div>
          )}

          {selectedRun && selectedRun.status === "running" && (
            <div style={{ textAlign: "center", paddingTop: 80, color: "#f59e0b" }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
              <div style={{ fontWeight: 600 }}>Run in progress…</div>
              <div style={{ color: "var(--text-muted)", fontSize: 14, marginTop: 4 }}>Polling {selectedRun.prompt_count} prompts across {selectedRun.models?.length ?? 0} models</div>
            </div>
          )}

          {selectedRun && selectedRun.status !== "running" && !loading && results.length > 0 && (
            <>
              {/* Summary row */}
              <div style={{ display: "flex", gap: 12, marginBottom: 24, flexWrap: "wrap" }}>
                {models.map((m) => {
                  const rate = mentionRate(m);
                  return (
                    <div key={m} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: "14px 20px", minWidth: 140 }}>
                      <div style={{ fontSize: 12, color: MODEL_COLORS[m], fontWeight: 600, marginBottom: 4 }}>{m}</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: rate !== null && rate > 0 ? MODEL_COLORS[m] : "var(--text-muted)" }}>
                        {rate ?? "—"}
                        {rate !== null && <span style={{ fontSize: 14, fontWeight: 400 }}>%</span>}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>mention rate</div>
                    </div>
                  );
                })}
              </div>

              {/* Prompt grid */}
              <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#f9f9f9", borderBottom: "1px solid var(--border)" }}>
                      <th style={{ textAlign: "left", padding: "10px 14px", fontWeight: 600, color: "var(--text-muted)" }}>Prompt</th>
                      <th style={{ textAlign: "center", padding: "10px 10px", fontWeight: 600, color: "var(--text-muted)", width: 60 }}>Intent</th>
                      {models.map((m) => (
                        <th key={m} style={{ textAlign: "center", padding: "10px 10px", fontWeight: 600, color: MODEL_COLORS[m], width: 80 }}>{m}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {prompts.map((p) => (
                      <Fragment key={p.id}>
                        <tr
                          onClick={() => setExpandedRow(expandedRow === p.id ? null : p.id)}
                          style={{ borderBottom: "1px solid var(--border)", cursor: "pointer", background: expandedRow === p.id ? "#fafaf9" : "transparent" }}
                        >
                          <td style={{ padding: "10px 14px", color: "var(--text)" }}>{p.text}</td>
                          <td style={{ textAlign: "center", padding: "10px 10px" }}>
                            <span style={{ fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: 4, background: INTENT_COLORS[p.intent_label] + "22", color: INTENT_COLORS[p.intent_label] }}>
                              {p.intent_label}
                            </span>
                          </td>
                          {models.map((m) => {
                            const res = resultFor(p.id, m);
                            if (!res) return <td key={m} style={{ textAlign: "center" }}>—</td>;
                            return (
                              <td key={m} style={{ textAlign: "center", padding: "10px 10px" }}>
                                {res.error ? (
                                  <span title={res.error} style={{ color: "#ef4444" }}>✗</span>
                                ) : res.mentioned ? (
                                  <span style={{ color: "#10b981", fontWeight: 700 }} title={res.rank ? `rank ${res.rank}` : "mentioned"}>
                                    ✓{res.rank ? <sup style={{ fontSize: 10 }}>{res.rank}</sup> : null}
                                  </span>
                                ) : (
                                  <span style={{ color: "#e4e4e7" }}>–</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                        {expandedRow === p.id && (
                          <tr key={`${p.id}-expand`} style={{ borderBottom: "1px solid var(--border)", background: "#fafaf9" }}>
                            <td colSpan={models.length + 2} style={{ padding: "0 14px 14px" }}>
                              <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                                {models.map((m) => {
                                  const res = resultFor(p.id, m);
                                  if (!res) return null;
                                  return (
                                    <div key={m} style={{ flex: "1 1 200px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
                                      <div style={{ fontSize: 11, fontWeight: 700, color: MODEL_COLORS[m], marginBottom: 6 }}>{m}</div>
                                      {res.error && <div style={{ color: "#ef4444", fontSize: 12 }}>{res.error}</div>}
                                      {!res.error && (
                                        <>
                                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 4 }}>
                                            {res.mentioned ? `✓ Mentioned${res.rank ? ` at rank ${res.rank}` : ""}` : "✗ Not mentioned"}
                                          </div>
                                          {res.competitors_mentioned.length > 0 && (
                                            <div style={{ fontSize: 12, marginBottom: 4 }}>
                                              <span style={{ color: "var(--text-muted)" }}>Competitors: </span>
                                              {res.competitors_mentioned.join(", ")}
                                            </div>
                                          )}
                                          {res.citations.length > 0 && (
                                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                              {res.citations.slice(0, 3).map((c, i) => (
                                                <div key={i} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                  <a href={c} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>{c}</a>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
