-- Run this in your Supabase SQL editor to set up the Agentic Shelf schema.

create table if not exists as_brands (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  website      text,
  instagram    text,
  tiktok       text,
  category     text,
  competitors  jsonb default '[]',
  aliases      jsonb default '[]',
  created_at   timestamptz default now()
);

create table if not exists as_prompts (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid references as_brands on delete cascade,
  text         text not null,
  intent_label text not null, -- category | attribute | use_case | comparison
  created_at   timestamptz default now()
);

create table if not exists as_runs (
  id             uuid primary key default gen_random_uuid(),
  brand_id       uuid references as_brands on delete cascade,
  status         text not null default 'running', -- running | completed | failed
  models         jsonb default '[]',
  prompt_count   int default 0,
  started_at     timestamptz default now(),
  completed_at   timestamptz
);

create table if not exists as_results (
  id                    uuid primary key default gen_random_uuid(),
  run_id                uuid references as_runs on delete cascade,
  prompt_id             uuid references as_prompts on delete cascade,
  model                 text not null, -- claude | openai | gemini | perplexity
  raw_response          text,
  mentioned             boolean default false,
  rank                  int,
  competitors_mentioned jsonb default '[]',
  citations             jsonb default '[]',
  error                 text,
  created_at            timestamptz default now()
);

-- Fast lookups by run and brand
create index if not exists as_results_run_id on as_results(run_id);
create index if not exists as_runs_brand_id on as_runs(brand_id);
create index if not exists as_prompts_brand_id on as_prompts(brand_id);
