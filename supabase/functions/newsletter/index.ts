// Thương Về · newsletter
// Single opt-in for the weekly letter, without keeping emails in Supabase.
//
// 1. The site adds a row to public.newsletter_signup (email + language).
// 2. A Database Webhook calls this function (POST). It adds the address to the
//    Brevo list, then deletes the row.
// Brevo adds the unsubscribe link to every campaign you send to the list.
// Someone who unsubscribed is not added back: Brevo keeps them blocklisted.
//
// Secrets (Edge Functions → Secrets), shared with lixi-notify:
//   WEBHOOK_SECRET, BREVO_API_KEY
// New:
//   NEWSLETTER_LIST_ID     the Brevo list id for Vietnamese readers (a number)
//   NEWSLETTER_LIST_ID_EN  optional, a second list for English readers
// Deploy with "Verify JWT" turned OFF.

const env = (k: string) => Deno.env.get(k) ?? "";

// Constant-time comparison, so the response time does not leak the secret.
function sameSecret(got: string | null): boolean {
  const want = env("WEBHOOK_SECRET");
  if (!want || !got || got.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return d === 0;
}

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

const listFor = (l: string) => Number(l === "en" && env("NEWSLETTER_LIST_ID_EN") ? env("NEWSLETTER_LIST_ID_EN") : env("NEWSLETTER_LIST_ID"));
const okEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 120;

async function request(req: Request): Promise<Response> {
  if (!sameSecret(req.headers.get("x-webhook-secret"))) {
    return new Response("forbidden", { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const rec = body?.record;
  if (body?.type !== "INSERT" || !rec?.id) return new Response("ignored");
  const drop = () => db(`newsletter_signup?id=eq.${encodeURIComponent(rec.id)}`, { method: "DELETE" });
  const email = String(rec.email ?? "").trim().toLowerCase(), l = rec.l === "en" ? "en" : "vi";
  if (!okEmail(email)) { await drop(); return new Response("bad email"); }
  const list = listFor(l);
  if (!list) return new Response("NEWSLETTER_LIST_ID is not a number", { status: 500 });
  const r = await brevo("contacts", {
    method: "POST",
    body: JSON.stringify({ email, listIds: [list], updateEnabled: true }),
  });
  if (!r.ok) return new Response("brevo failed: " + (await r.text()), { status: 502 });
  await drop();
  return new Response("added");
}

Deno.serve((req) => req.method === "POST" ? request(req) : new Response("method", { status: 405 }));
