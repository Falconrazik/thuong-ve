// Thương Về · newsletter
// Double opt-in for the weekly letter, without storing emails in Supabase.
//
// 1. The site adds a row to public.newsletter_signup (email + language).
// 2. A Database Webhook calls this function (POST). If the address is not on the
//    list yet, it sends one confirmation email with a signed link, then deletes the row.
// 3. The person clicks the link (GET). The function checks the signature and adds
//    them to the Brevo list, then sends them back to thuongve.org.
// Brevo adds the unsubscribe link to every campaign you send to the list.
//
// Secrets (Edge Functions → Secrets), shared with lixi-notify:
//   WEBHOOK_SECRET, BREVO_API_KEY, SENDER_EMAIL, SENDER_NAME
// New:
//   NEWSLETTER_LIST_ID     the Brevo list id for Vietnamese readers (a number)
//   NEWSLETTER_LIST_ID_EN  optional, a second list for English readers
// Deploy with "Verify JWT" turned OFF.

const SITE = "https://thuongve.org/";
const env = (k: string) => Deno.env.get(k) ?? "";
const DAY = 86400;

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

const b64u = (b: Uint8Array) => {
  let s = ""; b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function sign(msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("WEBHOOK_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("newsletter|" + msg))));
}
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const listFor = (l: string) => Number(l === "en" && env("NEWSLETTER_LIST_ID_EN") ? env("NEWSLETTER_LIST_ID_EN") : env("NEWSLETTER_LIST_ID"));
const okEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 120;
const back = (s: string) => new Response(null, { status: 303, headers: { location: SITE + "?thu=" + s + "#letter" } });

async function onList(email: string, list: number): Promise<boolean> {
  const r = await brevo("contacts/" + encodeURIComponent(email));
  if (!r.ok) return false;
  const c = await r.json();
  return !c.emailBlacklisted && Array.isArray(c.listIds) && c.listIds.includes(list);
}

// Step 3: the person clicked the link in the confirmation email.
async function confirm(u: URL): Promise<Response> {
  const e = (u.searchParams.get("e") ?? "").toLowerCase(), l = u.searchParams.get("l") === "en" ? "en" : "vi";
  const ts = Number(u.searchParams.get("ts")), t = u.searchParams.get("t") ?? "";
  if (!okEmail(e) || !ts || !same(t, await sign(`${e}|${l}|${ts}`))) return back("bad");
  if (Date.now() / 1000 - ts > 7 * DAY) return back("old");
  const r = await brevo("contacts", {
    method: "POST",
    body: JSON.stringify({ email: e, listIds: [listFor(l)], updateEnabled: true, emailBlacklisted: false }),
  });
  return r.ok || r.status === 204 ? back("ok") : back("err");
}

// Step 2: a new signup row was added.
async function request(req: Request): Promise<Response> {
  if (!env("WEBHOOK_SECRET") || req.headers.get("x-webhook-secret") !== env("WEBHOOK_SECRET")) {
    return new Response("forbidden", { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const rec = body?.record;
  if (body?.type !== "INSERT" || !rec?.id) return new Response("ignored");
  const drop = () => db(`newsletter_signup?id=eq.${encodeURIComponent(rec.id)}`, { method: "DELETE" });
  const email = String(rec.email ?? "").trim().toLowerCase(), l = rec.l === "en" ? "en" : "vi", en = l === "en";
  if (!okEmail(email)) { await drop(); return new Response("bad email"); }
  if (await onList(email, listFor(l))) { await drop(); return new Response("already subscribed"); }

  const ts = Math.floor(Date.now() / 1000);
  const fn = env("SUPABASE_URL") + "/functions/v1/newsletter";
  const link = `${fn}?e=${encodeURIComponent(email)}&l=${l}&ts=${ts}&t=${await sign(`${email}|${l}|${ts}`)}`;
  const subject = en ? "Confirm your weekly letter from Thương Về" : "Xác nhận nhận thư hằng tuần từ Thương Về";
  const lead = en
    ? "Each week we send one short letter about three people who need help, each with the official link to give."
    : "Mỗi tuần, chúng tôi gửi một bức thư ngắn kể về ba người đang cần giúp, mỗi người kèm đường dẫn chính thức để ủng hộ.";
  const ask = en ? "Click the button to confirm this is your email." : "Bấm nút bên dưới để xác nhận đây là email của bạn.";
  const btn = en ? "Yes, send me the letter" : "Vâng, gửi thư cho tôi";
  const foot = en
    ? "If you didn't ask for this, ignore this email and you won't hear from us. The link works for 7 days."
    : "Nếu bạn không đăng ký, cứ bỏ qua email này, chúng tôi sẽ không gửi gì thêm. Đường dẫn dùng được trong 7 ngày.";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,sans-serif;color:#171313">
<div style="max-width:520px;margin:0 auto;padding:24px">
<div style="background:#fbf8f1;padding:28px 24px;border-top:6px solid #b8391f;box-shadow:0 2px 0 #1d3f8a">
<p style="margin:0 0 6px;color:#b8391f;letter-spacing:3px;font-size:12px;font-weight:bold">THƯƠNG VỀ · ${en ? "WEEKLY LETTER" : "THƯ HẰNG TUẦN"}</p>
<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:26px;line-height:1.25;font-weight:normal">${en ? "Three stories, every week" : "Mỗi tuần, ba câu chuyện"}</h1>
<p style="margin:0 0 10px;font-size:16px;line-height:1.55">${lead}</p>
<p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#5d5650">${ask}</p>
<a href="${link}" style="display:inline-block;background:#b8391f;color:#fff;text-decoration:none;font-weight:bold;padding:13px 22px">${btn} →</a>
</div>
<p style="font-size:12px;color:#5d5650;line-height:1.5;margin:16px 4px">${foot}</p>
</div></body></html>`;

  const sent = await brevo("smtp/email", {
    method: "POST",
    body: JSON.stringify({
      sender: { email: env("SENDER_EMAIL"), name: env("SENDER_NAME") || "Thương Về" },
      to: [{ email }],
      subject,
      htmlContent: html,
      textContent: `${lead}\n${ask}\n${link}\n\n${foot}`,
    }),
  });
  if (!sent.ok) return new Response("email failed: " + (await sent.text()), { status: 502 });
  await drop();
  return new Response("sent");
}

Deno.serve((req) => {
  if (req.method === "GET") return confirm(new URL(req.url));
  if (req.method === "POST") return request(req);
  return new Response("method", { status: 405 });
});
