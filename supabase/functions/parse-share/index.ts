import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const j = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return j({ error: "Unauthorized" }, 401);
    const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: u, error: uErr } = await supa.auth.getUser();
    if (uErr || !u?.user) return j({ error: "Unauthorized" }, 401);

    const { text } = await req.json().catch(() => ({}));
    const raw = (text || "").toString().slice(0, 4000);
    if (!raw.trim()) return j({ error: "empty" }, 400);

    const key = Deno.env.get("LOVABLE_API_KEY");
    if (!key) return j({ error: "AI not configured" }, 500);

    const sys = `Extract a single financial transaction from arbitrary text (SMS, UPI notification, receipt, chat message). Respond ONLY as compact JSON with keys: amount (number, no currency symbol), category (short guess like "Food","Shopping","Fuel","Bills","UPI","Bank Transfer","Salary","Refund","Other"), payment_method ("Cash"|"Card"|"UPI"|"Bank Transfer"|null), date (YYYY-MM-DD, today if unknown), notes (short human summary, <=80 chars). If the text is unclear, still guess reasonably. Return ONLY JSON, no prose.`;

    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.6-flash",
        messages: [
          { role: "system", content: sys },
          { role: "user", content: raw },
        ],
      }),
    });
    if (!r.ok) return j({ error: "ai_failed", status: r.status, body: await r.text() }, r.status);
    const data = await r.json();
    let content = data?.choices?.[0]?.message?.content?.toString() ?? "{}";
    content = content.replace(/```json|```/g, "").trim();
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start >= 0 && end > start) content = content.slice(start, end + 1);
    let parsed: any = {};
    try { parsed = JSON.parse(content); } catch { parsed = {}; }

    const today = new Date().toISOString().slice(0, 10);
    return j({
      amount: Number(parsed.amount) || 0,
      category: (parsed.category || "Other").toString().slice(0, 40),
      payment_method: parsed.payment_method || null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : today,
      notes: (parsed.notes || raw.slice(0, 80)).toString().slice(0, 200),
      raw,
    });
  } catch (e) {
    return j({ error: String((e as Error).message || e) }, 500);
  }
});
