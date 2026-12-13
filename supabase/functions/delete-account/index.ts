import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "no auth" }), { status: 401, headers: corsHeaders });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) return new Response(JSON.stringify({ error: "invalid user" }), { status: 401, headers: corsHeaders });

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const uid = user.id;

    // Delete child & relationship tables before parent tables to respect FK constraints.
    const userTables = [
      "ledger_adjustments",
      "ledger_month_flags",
      "net_worth_items",
      "user_page_settings",
      "big_spendings",
      "big_spending_categories",
      "badges",
      "transactions",
      "ledger_entries",
      "custom_ledgers",
      "incoming",
      "outgoing",
      "salary_budget",
      "savings",
      "profiles",
    ];
    for (const table of userTables) {
      const { error } = await admin.from(table).delete().eq("user_id", uid);
      if (error) {
        console.error(`Failed deleting from ${table}:`, error.message);
      }
    }

    await admin.from("friendships").delete().or(`requester_id.eq.${uid},addressee_id.eq.${uid}`);
    await admin.from("shared_badges").delete().or(`from_user_id.eq.${uid},to_user_id.eq.${uid}`);

    // Delete the auth user — frees the email/phone for re-signup
    const { error: delErr } = await admin.auth.admin.deleteUser(uid);
    if (delErr) return new Response(JSON.stringify({ error: delErr.message }), { status: 500, headers: corsHeaders });

    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: corsHeaders });
  }
});
