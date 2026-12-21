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

export const SITE = "https://thuongve.org/";
const MAGDV = "https://maiamgiadinhviet.vn/hoan-canh/";

export type Lang = "vi" | "en";
export type Story = {
  type: string; ep: number; s: string; nm?: string; a?: number; p?: string; ph?: string;
  video?: string; photo?: { u: string; by?: string; from?: string }; vi: string[]; en?: string[];
};
export type Data = { episodes: { n: number; y: string }[]; stories: Story[] };

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// Whole sentences from the first paragraph, up to about four lines in an email.
function excerpt(s: string, max = 420): string {
  const parts = (s || "").split("\n")[0].split(/(?<=[.!?])\s+/);
  let o = parts[0] || "";
  for (const p of parts.slice(1)) { if ((o + " " + p).length > max) break; o += " " + p; }
  return o;
}

const T = {
  vi: {
    kick: "THƯƠNG VỀ · THƯ HẰNG TUẦN",
    head: "Mỗi tuần, ba câu chuyện",
    intro: (ep: number) =>
      `Tuần này, chương trình Mái Ấm Gia Đình Việt (tập ${ep}) kể về ba bạn nhỏ đang cần giúp. Mỗi câu chuyện có đường dẫn đến trang chính thức của chương trình, nơi ghi số tài khoản để bạn ủng hộ thẳng cho gia đình.`,
    age: (a: number) => `${a} tuổi`,
    read: "Đọc câu chuyện",
    give: "Trang ủng hộ chính thức",
    photoBy: (b: string) => `Ảnh: ${b}`,
    videoBy: "Ảnh từ video chính thức của Mái Ấm Gia Đình Việt trên YouTube",
    video: "Xem tập phim",
    safeH: "Trước khi chuyển tiền",
    safe: "Chỉ chuyển vào số tài khoản ghi trên trang chính thức của chương trình. Thương Về không nhận tiền và không bao giờ nhắn tin xin tiền.",
    foot: "Bạn nhận thư này vì đã đăng ký ở thuongve.org. Nếu thư nằm trong mục Quảng cáo, hãy kéo nó sang mục Chính để không lỡ thư tuần sau.",
    unsub: "Hủy đăng ký",
    web: "Xem trên web",
    subject: (n: string) => `Thư tuần này: ${n}`,
    date: (d: Date) => `Thứ Bảy, ${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`,
  },
  en: {
    kick: "THƯƠNG VỀ · WEEKLY LETTER",
    head: "Three stories, every week",
    intro: (ep: number) =>
      `This week, the Mái Ấm Gia Đình Việt program (episode ${ep}) tells the stories of three children who need help. Each one links to the program's official page, which lists the account so you can give directly to the family.`,
    age: (a: number) => `age ${a}`,
    read: "Read the story",
    give: "Official page to give",
    photoBy: (b: string) => `Photo: ${b}`,
    videoBy: "Still from the official Mái Ấm Gia Đình Việt video on YouTube",
    video: "Watch the episode",
    safeH: "Before you send money",
    safe: "Only send to the account listed on the program's official page. Thương Về never takes money and never messages you asking for it.",
    foot: "You get this letter because you signed up at thuongve.org. If it landed in Promotions, drag it to Primary so you don't miss next week's.",
    unsub: "Unsubscribe",
    web: "View in browser",
    subject: (n: string) => `This week's letter: ${n}`,
    date: (d: Date) =>
      `Saturday, ${["January","February","March","April","May","June","July","August","September","October","November","December"][d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`,
  },
};

// The three families of an episode, newest first, only ones with a title in this language.
export function pick(data: Data, lang: Lang, sent: number[], ep?: number): { ep: number; list: Story[] } | null {
  const fam = data.stories.filter((x) => x.type === "family" && x[lang]?.[0] && x[lang]?.[1]);
  const eps = [...new Set(fam.map((x) => x.ep))].sort((a, b) => b - a);
  const e = ep ?? eps.find((n) => !sent.includes(n));
  if (!e) return null;
  const list = fam.filter((x) => x.ep === e).slice(0, 3);
  return list.length ? { ep: e, list } : null;
}

export function build(data: Data, lang: Lang, ep: number, list: Story[], now = new Date()): { subject: string; html: string } {
  const t = T[lang];
  const vn = new Date(now.getTime() + 7 * 3600e3); // date as seen in Vietnam
  // The same picture the website shows: the program's photo, else the video still, else our drawing.
  const pic = (x: Story): { src: string; cap: string; href: string } | null =>
    x.photo?.u ? { src: x.photo.u, cap: t.photoBy(x.photo.by || "Mái Ấm Gia Đình Việt"), href: x.photo.from || MAGDV + x.s + "/" }
    : x.video ? { src: `https://i.ytimg.com/vi/${x.video}/hqdefault.jpg`, cap: t.videoBy, href: `https://www.youtube.com/watch?v=${x.video}` }
    : x.ph ? { src: `${SITE}img/mail/${x.ph}.jpg`, cap: "", href: SITE + "#s=" + x.s } : null;
  // The name the story itself uses: "Vân Anh" for Thạch Thị Vân Anh, "Thúy" for Bùi Thị Minh Thúy.
  const first = (x: Story) => {
    const w = (x.nm || "").trim().split(/\s+/), two = w.slice(-2).join(" ");
    return w.length > 2 && (x.vi?.[1] || "").includes(two) ? two : w.pop() || "";
  };
  const meta = (x: Story) => [[first(x), x.a ? t.age(x.a) : ""].filter(Boolean).join(", "), x.p].filter(Boolean).join(" · ");
  const yt = data.episodes.find((e) => e.n === ep)?.y || "";
  const F = "font-family:'Be Vietnam Pro',Helvetica,Arial,sans-serif";
  const S = "font-family:'Playfair Display',Georgia,'Times New Roman',serif";
  const btn = (href: string, label: string, solid: boolean) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:0 8px 8px 0"><tr><td style="background:${solid ? "#b8391f" : "#f6f1e6"};border:1.5px solid ${solid ? "#b8391f" : "#12292d"}"><a href="${esc(href)}" style="display:inline-block;padding:11px 18px;${F};font-size:14px;font-weight:700;color:${solid ? "#ffffff" : "#12292d"};text-decoration:none">${esc(label)}</a></td></tr></table>`;

  const card = (x: Story, k: number) => `
<tr><td style="padding:0 0 28px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#fbf8f1;border:1px solid #e4dccb">
  <tr><td style="padding:16px 22px 14px;border-bottom:1px solid #e4dccb">
   <span style="display:inline-block;background:#12292d;color:#f6f1e6;${F};font-size:11px;font-weight:700;letter-spacing:2px;padding:4px 8px">0${k + 1} / 0${list.length}</span>
  </td></tr>
  ${(() => { const p = pic(x); return p ? `<tr><td><a href="${esc(SITE + "#s=" + x.s)}"><img src="${esc(p.src)}" width="554" alt="${esc(x[lang]![0])}" style="display:block;width:100%;max-width:554px;height:auto;border:0;background:#efe8da"></a>${p.cap ? `<p style="margin:0;padding:6px 22px 0;${F};font-size:11px;line-height:1.5;color:#8a7f72"><a href="${esc(p.href)}" style="color:#8a7f72;text-decoration:none">${esc(p.cap)}</a></p>` : ""}</td></tr>` : ""; })()}
  <tr><td style="padding:20px 22px 22px">
   <p style="margin:0 0 8px;${F};font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#b8391f">${esc(meta(x))}</p>
   <h2 style="margin:0 0 10px;${S};font-size:23px;line-height:1.3;font-weight:700;color:#12292d">${esc(x[lang]![0])}</h2>
   <p style="margin:0 0 18px;${F};font-size:15px;line-height:1.65;color:#3d4a4c">${esc(excerpt(x[lang]![1]))}</p>
   ${btn(SITE + "#s=" + x.s, t.read, false)}${btn(MAGDV + x.s + "/", t.give + " ↗", true)}
  </td></tr>
 </table>
</td></tr>`;

  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t.head)}</title>
<style>@media (max-width:620px){.box{width:100%!important}.wrap{padding:0 10px!important}.pad{padding:24px 18px!important}h1{font-size:30px!important}}</style></head>
<body style="margin:0;padding:0;background:#ece5d6">
<div style="display:none;max-height:0;overflow:hidden">${esc(list.map((x) => x[lang]![0]).join(" · "))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ece5d6"><tr><td align="center" class="wrap" style="padding:28px 16px">
<table role="presentation" class="box" width="600" align="center" cellpadding="0" cellspacing="0" border="0" style="width:600px">
 <tr><td style="padding:0 4px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
  <td valign="middle"><a href="${SITE}"><img src="${SITE}img/brand/logo.png" width="150" height="41" alt="Thương Về" style="display:block;width:150px;height:auto;border:0"></a></td>
  <td valign="middle" style="${F};font-size:12px;color:#7a6f63;text-align:right"><a href="{{ mirror }}" style="color:#7a6f63">${t.web}</a></td>
 </tr></table></td></tr>
 <tr><td style="background:#f6f1e6"><img src="${SITE}img/mail/air.png" width="600" alt="" style="display:block;width:100%;height:6px;border:0"></td></tr>
 <tr><td class="pad" style="background:#f6f1e6;padding:30px 24px 8px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
   <td valign="top">
    <p style="margin:0 0 10px;${F};font-size:11px;font-weight:700;letter-spacing:3px;color:#b8391f">${t.kick}</p>
    <h1 style="margin:0 0 6px;${S};font-size:36px;line-height:1.15;font-weight:700;color:#12292d">${t.head}</h1>
    <p style="margin:0;${F};font-size:13px;color:#7a6f63">${t.date(vn)}</p>
   </td>
   <td valign="top" width="64" style="padding-left:12px"><img src="${SITE}img/mail/stamp.png" width="52" alt="" style="display:block;width:52px;height:auto;border:0;transform:rotate(6deg)"></td>
  </tr></table>
  <p style="margin:22px 0 26px;${F};font-size:16px;line-height:1.65;color:#2c3a3c">${esc(t.intro(ep))}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${list.map(card).join("")}</table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border-left:4px solid #1d3f8a;background:#eef0f4"><tr><td style="padding:16px 18px">
   <p style="margin:0 0 6px;${F};font-size:13px;font-weight:700;color:#1d3f8a">${t.safeH}</p>
   <p style="margin:0;${F};font-size:14px;line-height:1.6;color:#2c3a3c">${t.safe}</p>
  </td></tr></table>
  ${yt ? `<p style="margin:0 0 26px;${F};font-size:14px;color:#2c3a3c"><a href="${esc(yt)}" style="color:#12292d;font-weight:700">${t.video} ${ep} ↗</a></p>` : ""}
 </td></tr>
 <tr><td style="background:#f6f1e6"><img src="${SITE}img/mail/air.png" width="600" alt="" style="display:block;width:100%;height:6px;border:0"></td></tr>
 <tr><td style="padding:20px 8px 8px;${F};font-size:12px;line-height:1.6;color:#7a6f63;text-align:center">
  ${t.foot}<br><a href="{{ unsubscribe }}" style="color:#7a6f63">${t.unsub}</a> · <a href="${SITE}" style="color:#7a6f63">thuongve.org</a>
 </td></tr>
</table></td></tr></table></body></html>`;
  const names = list.map(first).filter(Boolean);
  const join = lang === "vi" ? " và " : " and ";
  const who = names.length > 1 ? names.slice(0, -1).join(", ") + join + names[names.length - 1] : names[0] || "";
  return { subject: t.subject(who), html };
}

// ---------- secrets ----------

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
