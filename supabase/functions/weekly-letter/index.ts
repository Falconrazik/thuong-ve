// Thương Về · weekly-letter
// Builds the Saturday letter from the stories on thuongve.org and sends it through Brevo.
//
// Every Saturday at 7:00 (Vietnam time) a Supabase cron job calls this function (POST).
// It takes the three families from the newest episode that has not been sent yet,
// creates a Brevo email campaign for the list and sends it. Each episode is sent once
// (table public.letter_log). If there is no new episode, nothing is sent.
//
// Also useful by hand (all need the x-webhook-secret header):
//   POST ?preview=1            returns the letter as HTML, sends nothing
//   POST ?test=you@email.com   sends the letter only to that address, logs nothing
//   POST ?ep=217               build from a given episode instead of the newest unsent one
//   POST ?lang=en              preview or test the English letter
//
// Secrets (Edge Functions → Secrets), shared with the other functions:
//   WEBHOOK_SECRET, BREVO_API_KEY, SENDER_EMAIL, SENDER_NAME, NEWSLETTER_LIST_ID
//   NEWSLETTER_LIST_ID_EN  optional: when set, English readers get an English letter
// Deploy with "Verify JWT" turned OFF.

import { build, type Data, type Lang, pick, SITE } from "./letter.ts";

const env = (k: string) => Deno.env.get(k) ?? "";

// Constant-time comparison, so the response time does not leak the secret.
function sameSecret(got: string | null): boolean {
  const want = env("WEBHOOK_SECRET");
  if (!want || !got || got.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return d === 0;
}

// ---------- server ----------

function secretKey(): string {
  try { const k = JSON.parse(env("SUPABASE_SECRET_KEYS"))["default"]; if (k) return k; } catch { /* none */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
const db = (path: string, init: RequestInit = {}) => {
  const k = secretKey();
  const h: Record<string, string> = { apikey: k, "Content-Type": "application/json" };
  if (!k.startsWith("sb_")) h.Authorization = "Bearer " + k;
  return fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { ...init, headers: { ...h, ...(init.headers ?? {}) } });
};
const brevo = (path: string, init: RequestInit = {}) =>
  fetch("https://api.brevo.com/v3/" + path, {
    ...init,
    headers: { "api-key": env("BREVO_API_KEY"), "content-type": "application/json", accept: "application/json" },
  });

async function loadData(): Promise<Data> {
  const r = await fetch(SITE + "data/stories.js?t=" + Date.now());
  if (!r.ok) throw new Error("stories.js " + r.status);
  const s = await r.text();
  return JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1));
}

async function sendCampaign(lang: Lang, list: number, subject: string, html: string, ep: number): Promise<number> {
  const c = await brevo("emailCampaigns", {
    method: "POST",
    body: JSON.stringify({
      name: `Thư tuần · tập ${ep} · ${lang}`,
      subject,
      sender: { email: env("SENDER_EMAIL"), name: env("SENDER_NAME") || "Thương Về" },
      htmlContent: html,
      recipients: { listIds: [list] },
    }),
  });
  if (!c.ok) throw new Error("create campaign: " + (await c.text()));
  const { id } = await c.json();
  const s = await brevo(`emailCampaigns/${id}/sendNow`, { method: "POST" });
  if (!s.ok) throw new Error("send campaign: " + (await s.text()));
  return id;
}

async function handle(req: Request): Promise<Response> {
  if (!sameSecret(req.headers.get("x-webhook-secret"))) {
    return new Response("forbidden", { status: 403 });
  }
  const u = new URL(req.url);
  const lang: Lang = u.searchParams.get("lang") === "en" ? "en" : "vi";
  const epQ = Number(u.searchParams.get("ep")) || undefined;
  const test = (u.searchParams.get("test") || "").trim().toLowerCase();
  const data = await loadData();

  if (u.searchParams.get("preview") || test) {
    const p = pick(data, lang, [], epQ);
    if (!p) return new Response("no stories", { status: 404 });
    const { subject, html } = build(data, lang, p.ep, p.list);
    if (!test) return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    const r = await brevo("smtp/email", {
      method: "POST",
      body: JSON.stringify({
        sender: { email: env("SENDER_EMAIL"), name: env("SENDER_NAME") || "Thương Về" },
        to: [{ email: test }], subject: "[Thử] " + subject,
        htmlContent: html.replace("{{ unsubscribe }}", SITE).replace("{{ mirror }}", SITE),
      }),
    });
    return new Response(r.ok ? "test sent to " + test : "test failed: " + (await r.text()), { status: r.ok ? 200 : 502 });
  }

  // The weekly send.
  const logR = await db("letter_log?select=ep");
  if (!logR.ok) return new Response("letter_log: " + (await logR.text()), { status: 500 });
  const sent = (await logR.json()).map((r: { ep: number }) => r.ep);
  const p = pick(data, "vi", sent, epQ);
  if (!p) return new Response("nothing new to send");
  if (sent.includes(p.ep)) return new Response(`episode ${p.ep} was already sent`);
  const out: string[] = [];
  const vi = build(data, "vi", p.ep, p.list);
  const idVi = await sendCampaign("vi", Number(env("NEWSLETTER_LIST_ID")), vi.subject, vi.html, p.ep);
  out.push("vi campaign " + idVi);
  const enList = Number(env("NEWSLETTER_LIST_ID_EN"));
  const pe = enList ? pick(data, "en", [], p.ep) : null;
  if (pe) {
    const en = build(data, "en", pe.ep, pe.list);
    out.push("en campaign " + (await sendCampaign("en", enList, en.subject, en.html, p.ep)));
  }
  await db("letter_log", { method: "POST", body: JSON.stringify({ ep: p.ep, campaign: idVi }), headers: { Prefer: "return=minimal" } });
  return new Response(`episode ${p.ep}: ` + out.join(", "));
}

Deno.serve(async (req) => {
  try { return req.method === "POST" ? await handle(req) : new Response("method", { status: 405 }); }
  catch (e) { console.error(e); return new Response("error", { status: 500 }); }
});
