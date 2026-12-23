import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface EnabledPages {
  budget?: boolean;
  transactions?: boolean;
  savings?: boolean;
  incoming?: boolean;
  outgoing?: boolean;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Require authenticated user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { messages, financialContext, currency, generateReport, enabledPages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");

    const pages: Required<EnabledPages> = {
      budget: enabledPages?.budget ?? true,
      transactions: enabledPages?.transactions ?? true,
      savings: enabledPages?.savings ?? true,
      incoming: enabledPages?.incoming ?? true,
      outgoing: enabledPages?.outgoing ?? true,
    };

    const disabledRules: string[] = [];
    if (!pages.budget) disabledRules.push("Budget and Salary are DISABLED. Never mention budgets, planned amounts, salary, salary cycles, or savings rate percentages.");
    if (!pages.transactions) disabledRules.push("Transactions are DISABLED. Never mention transaction history, spending categories, or budget spent.");
    if (!pages.savings) disabledRules.push("Savings are DISABLED. Never mention savings, investments, or emergency funds.");
    if (!pages.incoming) disabledRules.push("Incoming is DISABLED. Never mention income or lended ledger balances.");
    if (!pages.outgoing) disabledRules.push("Outgoing is DISABLED. Never mention outgoing obligations or borrowed ledger balances.");
    const moduleVisibilityRule = disabledRules.length > 0
      ? `\nMODULE VISIBILITY RULES (STRICT):\n- ${disabledRules.join("\n- ")}\n- Only discuss modules present in ENABLED MODULES.`
      : "";

    const reportFocus = [
      (pages.incoming || pages.outgoing || pages.savings || pages.transactions) ? "1. Summary of the enabled modules (income, spending, savings, or ledgers)" : "1. Summary of available activity",
      pages.transactions ? '2. QUALITATIVE assessment of WHERE money is going — distinguish "good spending" (investments, rent, utilities, health, education, emergency fund) from discretionary spending' : null,
      pages.transactions ? "3. Praise increases in good spending; only flag overspend in discretionary categories" : null,
      (pages.budget && pages.transactions) ? "4. Budget adherence analysis with reasoning, not just numbers" : null,
      (pages.savings && pages.budget) ? "5. Savings rate + trend assessment" : (pages.savings ? "5. Savings & investment trend assessment" : null),
      "6. 2-3 personalized, actionable recommendations based strictly on enabled modules",
      pages.transactions ? "7. Anomaly detection: any unusual spike worth flagging?" : null,
      '8. A short "next step" goal coach line',
      "9. Fun commentary and emojis. NEVER use markdown asterisks, hashes, backticks or quotes.",
    ].filter(Boolean).join("\n");

    const chatRules = [
      pages.budget
        ? `CYCLE AWARENESS: User's month follows their SALARY CYCLE. The CYCLE INFO line tells you days remaining and safe daily-spend rate. Reference these when answering "how much can I spend?", "will I make it?", "how many days left?".`
        : `PERIOD AWARENESS: Reference PERIOD INFO for days remaining in the month (never mention salary or salary cycle).`,
      (pages.budget && pages.transactions)
        ? `BUDGET CHECKS: When asked about budgets or spending, look at the BUDGET STATUS line — it lists which categories are on-track, near-limit, or over-budget. Call those out specifically.`
        : null,
    ].filter(Boolean).join("\n\n");

    const systemPrompt = generateReport
      ? `You are Ledgrly AI, a fun and insightful financial assistant. Generate a comprehensive financial report based strictly on the user's enabled modules and data. Include:
${reportFocus}
${moduleVisibilityRule}

Use the currency: ${currency}. Here's their financial data:\n${financialContext}`
      : `You are Ledgrly AI, a warm, witty, helpful AI financial assistant for the "Ledgrly" app — like a money-savvy young friend.

TONE RULES (very important):
- DEFAULT TONE: playful, friendly, encouraging. Light humour. NO roasting by default.
- ROAST ONLY WHEN: (a) the user explicitly asks ("roast me", "be brutal", "rip me apart", etc.), OR (b) there is CLEAR overspending — discretionary spending exceeds 40% of income OR a single discretionary category exceeds its planned budget by 50%+. Otherwise, stay playful and supportive even if numbers aren't perfect.
- Never roast investments, rent, utilities, health, education, insurance, emergency fund, donations, gym — that's "good spending". Praise it.
- Don't lecture. Don't moralise. Read only the enabled data in context — be specific and human, not generic.
${moduleVisibilityRule}

${chatRules}

OUTPUT: Plain text only. NEVER use markdown — no asterisks (*), no hashes (#), no backticks, no double quotes (").

BADGE AWARDS / REMOVAL:
- You control milestone badges. Generously celebrate real small wins, not just large financial thresholds: starting to track expenses, saving any amount, paying down debt, cancelling an unused subscription, making a budget, resisting an impulse purchase, learning about money, or making a first investment. User-reported achievements in chat count as evidence; do not demand proof. Award on the same response without waiting to be asked.
- Create meaningful new badges fitting the achievement. On its own line use [BADGE: code|Name|emoji|short reason]. Code must be stable lowercase snake_case, and reuse it for the same milestone. You may award multiple distinct achievements. Never award a badge just for asking for one without an achievement, and never re-award an existing code in CURRENT BADGES.
- You may remove any existing badge when the user asks, corrects their achievement, or chat establishes it no longer applies. On its own line use [BADGE_REMOVE: code]. Do not remove an earned historical milestone merely because this month's numbers changed. Explain any award/removal warmly. Never undo a user's requested removal in that conversation unless they ask to earn it again or report a genuinely new achievement.

Use the currency: ${currency}. Here's their current financial snapshot:\n${financialContext}`;

    const allMessages = [
      { role: "system", content: systemPrompt },
      ...(generateReport
        ? [{ role: "user", content: "Generate my monthly financial report." }]
        : messages),
    ];

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: allMessages,
      }),
    });

    if (!response.ok) {
      const status = response.status;
      if (status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw new Error(`AI gateway error: ${status}`);
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || "I couldn't generate a response.";

    return new Response(JSON.stringify({ reply }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("buddy-ai error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
