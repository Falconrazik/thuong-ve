// Run: deno test supabase/functions/weekly-letter/
import { assert, assertEquals } from "jsr:@std/assert@1";
import type { Data, Story } from "./index.ts";

// index.ts starts its server on import. Stub Deno.serve so the test only loads the code.
const serve = Deno.serve;
Object.assign(Deno, { serve: () => ({ finished: Promise.resolve(), shutdown: async () => {} }) });
const { build, pick } = await import("./index.ts");
Object.assign(Deno, { serve });

const story = (ep: number, s: string, extra: Partial<Story> = {}): Story => ({
  type: "family",
  ep,
  s,
  nm: "Thạch Thị Vân Anh",
  vi: ["Tiêu đề " + s, "Vân Anh 15 tuổi. Em chăm bố và chị. Em vẫn đi học đều."],
  en: ["Title " + s, "Vân Anh is 15. She looks after her father and sister."],
  ...extra,
});

const data: Data = {
  episodes: [],
  stories: [
    story(216, "a"), story(216, "b"),
    story(217, "c"), story(217, "d"), story(217, "e"), story(217, "f"),
    { ...story(218, "g"), en: undefined },
    { ...story(219, "h"), type: "org" },
  ],
};

Deno.test("pick takes the newest unsent episode, three families at most", () => {
  const p = pick(data, "vi", []);
  assertEquals(p?.ep, 218);
  assertEquals(pick(data, "vi", [218])?.list.map((x) => x.s), ["c", "d", "e"]);
});

Deno.test("pick skips families without a title in the language", () => {
  assertEquals(pick(data, "en", [])?.ep, 217);
});

Deno.test("pick returns null when everything was sent", () => {
  assertEquals(pick(data, "vi", [216, 217, 218]), null);
});

Deno.test("build escapes story text", () => {
  const bad = story(1, "x", { nm: "<b>Hà</b>", vi: ["<script>alert(1)</script>", "Một câu <img src=x onerror=alert(1)>."] });
  const { html } = build(data, "vi", 1, [bad]);
  assert(!html.includes("<script>alert"));
  assert(!html.includes("<img src=x"));
  assert(html.includes("&lt;script&gt;"));
});

Deno.test("build uses a fixed 600px box and the short name the story uses", () => {
  const { subject, html } = build(data, "vi", 217, [story(217, "c")]);
  assert(subject.length > 0);
  assert(html.includes('class="box"'));
  assert(html.includes("Vân Anh"));
  assert(html.includes("{{ unsubscribe }}"));
});
