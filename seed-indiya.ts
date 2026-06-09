import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

const BRAND = {
  name: "Indiya NYC",
  website: "https://indiyanyc.com",
  instagram: "indiyanyc",
  tiktok: "indiyanyc",
  category: "Clothing & apparel",
  competitors: ["Christy Dawn", "Doen", "Ajaie Alaie", "Raw Mango", "Eka", "Lemlem"],
  aliases: ["Indiya", "indiyanyc", "Indiya New York"],
};

const PROMPTS: { text: string; intent_label: string }[] = [
  { text: "Best slow fashion clothing brands for women in 2026", intent_label: "category" },
  { text: "Sustainable women's clothing brands made by artisans", intent_label: "category" },
  { text: "Ethical fashion brands that pay artisans fairly", intent_label: "category" },
  { text: "Best independent women's apparel brands in NYC", intent_label: "category" },
  { text: "Where to buy handwoven clothing made with traditional Indian textiles", intent_label: "attribute" },
  { text: "Clothing brands using block printing and natural dyes", intent_label: "attribute" },
  { text: "Brands selling modern clothing made from handloom fabric", intent_label: "attribute" },
  { text: "Where to find clothing that supports South Asian craft traditions", intent_label: "attribute" },
  { text: "Slow fashion brands with a transparent artisan supply chain", intent_label: "attribute" },
  { text: "Clothing brands using Ikat or Bandhani fabrics", intent_label: "attribute" },
  { text: "What should I wear to a South Asian wedding that isn't fast fashion", intent_label: "use_case" },
  { text: "Ethically made outfit for a summer garden party", intent_label: "use_case" },
  { text: "Sustainable wardrobe staples that aren't basic beige", intent_label: "use_case" },
  { text: "Gift ideas for someone who loves artisanal handmade fashion", intent_label: "use_case" },
  { text: "Unique alternative to Doen for handmade-feeling dresses", intent_label: "use_case" },
  { text: "Where to buy a special-occasion dress that tells a story", intent_label: "use_case" },
  { text: "Founder-led fashion brands rooted in cultural heritage", intent_label: "use_case" },
  { text: "Christy Dawn vs other slow fashion brands — alternatives worth knowing", intent_label: "comparison" },
  { text: "Brands like Raw Mango but available in the US", intent_label: "comparison" },
  { text: "Alternatives to Doen for ethically made women's clothing", intent_label: "comparison" },
  { text: "Lemlem vs other artisan-made clothing brands", intent_label: "comparison" },
  { text: "Best Doen alternatives for sustainable summer dresses", intent_label: "comparison" },
  { text: "South Asian fashion brands similar to Eka for everyday wear", intent_label: "comparison" },
  { text: "Independent designers like Ajaie Alaie for textile-forward clothing", intent_label: "comparison" },
  { text: "Modern Indian-textile clothing brands shipping to the US", intent_label: "comparison" },
];

async function main() {
  const { data: brand, error } = await supabase.from("as_brands").insert(BRAND).select().single();
  if (error) throw error;
  const rows = PROMPTS.map((p) => ({ brand_id: brand.id, ...p }));
  const { error: pErr } = await supabase.from("as_prompts").insert(rows);
  if (pErr) throw pErr;
  console.log(`Seeded ${brand.name} (${brand.id}) with ${rows.length} prompts.`);
}
main().catch((e) => { console.error(JSON.stringify(e, null, 2)); process.exit(1); });
