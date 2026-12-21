// Thương Về · lixi-notify
// Called by a Database Webhook when a row is inserted into public.lixi
// (someone opened a Tết card and chose a home). If the sender left an email,
// send them one message with the link to the payment page, then delete the email.
//
// Secrets to set in Supabase (Edge Functions → Secrets):
//   WEBHOOK_SECRET  any long random text; the webhook must send it in the x-webhook-secret header
//   BREVO_API_KEY   from brevo.com → SMTP & API → API keys
//   SENDER_EMAIL    an address you verified in Brevo → Senders
//   SENDER_NAME     optional, defaults to "Thương Về"
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEYS are provided by Supabase.
// Deploy with "Verify JWT" turned OFF: the webhook proves itself with WEBHOOK_SECRET instead.

const SITE = "https://thuongve.org/";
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
  // Prefer the new secret key; legacy JWT keys may be disabled on newer projects.
  try { const k = JSON.parse(env("SUPABASE_SECRET_KEYS"))["default"]; if (k) return k; } catch { /* none */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
const db = (path: string, init: RequestInit = {}) => {
  const k = secretKey();
  const h: Record<string, string> = { apikey: k, "Content-Type": "application/json" };
  if (!k.startsWith("sb_")) h.Authorization = "Bearer " + k; // legacy service_role JWT
  return fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { ...init, headers: { ...h, ...(init.headers ?? {}) } });
};
const b64url = (o: unknown) => {
  const bytes = new TextEncoder().encode(JSON.stringify(o));
  let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function storyName(key: string, en: boolean): Promise<string> {
  try {
    const js = await (await fetch(SITE + "tet-stories.js")).text();
    const list = JSON.parse(js.slice(js.indexOf("=") + 1).trim().replace(/;\s*$/, ""));
    const s = list.find((x: { k: string }) => x.k === key);
    if (s) return s.w[en ? 1 : 0];
  } catch { /* fall through */ }
  return en ? "someone in need" : "một người đang cần giúp";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  if (!sameSecret(req.headers.get("x-webhook-secret"))) {
    return new Response("forbidden", { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const rec = body?.record;
  if (body?.type !== "INSERT" || !rec?.id || !rec?.story) return new Response("ignored");

  const r = await db(`lixi_notify?id=eq.${encodeURIComponent(rec.id)}&select=*`);
  if (!r.ok) return new Response("db read failed " + r.status + ": " + (await r.text()), { status: 500 });
  const rows = await r.json();
  if (!rows.length) return new Response("no email for this card");
  const n = rows[0];
  const en = n.l === "en";
  const to = n.to_name || (en ? "They" : "Người nhận");
  const who = await storyName(rec.story, en);
  const link = SITE + "tet#r=" + b64url({ id: rec.id, s: rec.story, to: n.to_name || "", fr: n.fr_name || "", w: n.w ?? 0, d: n.d ?? 0, l: n.l || "vi", a: Number(n.a) || 0 });

  const subject = en ? `🧧 ${to} chose where your lì xì goes` : `🧧 ${to} đã chọn nơi gửi lì xì`;
  const lead = en ? `${esc(to)} opened your Tết card and chose <b>${esc(who)}</b>.` : `${esc(to)} đã mở thiệp Tết và chọn <b>${esc(who)}</b>.`;
  const next = en ? "Open the page to see their story, the official account number and a QR code with your amount filled in." : "Mở trang để xem câu chuyện, số tài khoản chính thức và mã QR đã điền sẵn số tiền của bạn.";
  const btn = en ? "Send the lì xì" : "Gửi lì xì";
  const foot = en ? "You get this email once, because you asked to be told when they chose. We have now deleted your address. Thương Về never receives money." : "Bạn nhận thư này một lần vì đã nhờ chúng tôi báo khi người nhận chọn xong. Địa chỉ email của bạn đã được xóa. Thương Về không nhận tiền.";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,sans-serif;color:#171313">
<div style="max-width:520px;margin:0 auto;padding:24px">
<a href="${SITE}" style="display:inline-block;margin:0 0 14px"><img src="${SITE}img/brand/logo.png" width="150" height="41" alt="Thương Về" style="display:block;width:150px;height:auto;border:0"></a>
<div style="background:#a8201a;color:#fff4dc;padding:28px 24px;border:3px double #f2c14e">
<p style="margin:0 0 6px;color:#f2c14e;letter-spacing:3px;font-size:12px;font-weight:bold">THƯƠNG VỀ · ${en ? "LUNAR NEW YEAR" : "TẾT"}</p>
<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:28px;line-height:1.2">${esc(subject.slice(3))}</h1>
<p style="margin:0 0 10px;font-size:16px;line-height:1.55">${lead}</p>
<p style="margin:0 0 22px;font-size:15px;line-height:1.55;color:#f6d9a8">${next}</p>
<a href="${link}" style="display:inline-block;background:#f2c14e;color:#5e1a10;text-decoration:none;font-weight:bold;padding:13px 22px">${btn} →</a>
</div>
<p style="font-size:12px;color:#5d5650;line-height:1.5;margin:16px 4px">${foot}</p>
</div></body></html>`;

  const sent = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env("BREVO_API_KEY"), "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: env("SENDER_EMAIL"), name: env("SENDER_NAME") || "Thương Về" },
      to: [{ email: n.email }],
      subject,
      htmlContent: html,
      textContent: `${lead.replace(/<[^>]+>/g, "")}\n${next}\n${link}`,
    }),
  });
  if (!sent.ok) return new Response("email failed: " + (await sent.text()), { status: 502 });
  await db(`lixi_notify?id=eq.${encodeURIComponent(rec.id)}`, { method: "DELETE" });
  return new Response("sent");
});
