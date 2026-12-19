# Adding and updating stories

Every story on thuongve.org lives in **`data/stories.js`**, one entry per person. The main page, the letters, the map, "Tôi đã giúp", the Tết card and the email alerts all read from it. Adding a story never needs any change in Supabase or to the short-link setup.

**Only stories from Vietnam.** Every person or animal must be in Vietnam, with a Vietnamese province. Skip stories from other countries, even from Vietnamese charities' international partners.

## The weekly routine

1. Find new stories (sources below). Only stories that a named, official source has published.
2. Add one entry per person to `data/stories.js` (newest first inside its group).
3. Mark stories that the source says are fully helped with `"done": 1`.
4. Run the checks and rebuild the Tết page data:
   ```
   python3 tools/check_stories.py
   python3 tools/build_tet.py
   ```
5. Open a pull request. A person reviews every account number against its source link, then merges. GitHub Pages publishes in about two minutes.

## Sources

Prefer sources that publish a **video on their own official YouTube channel** (we embed it) or real photos on their own page (we link to them; we never copy press photos, see below).

| Source | Video? | How people give |
|---|---|---|
| Mái Ấm Gia Đình Việt (HTV7, Friday): maiamgiadinhviet.vn/hoan-canh/ and the show's YouTube clips | Yes, one clip per child | Each family's own bank account, on the official page |
| Cặp lá yêu thương (VTV1, with the Bank for Social Policies): VTV's YouTube and vtv.vn | Yes | The programme's own account at Ngân hàng Chính sách xã hội; copy it from the current episode or official page, never from an old article |
| Trái tim cho em (VTV, Quỹ Tấm lòng Việt, Viettel): children needing heart surgery | Yes | Quỹ Tấm lòng Việt's official channel for that case |
| Sát cánh cùng gia đình Việt (VOH radio, TP.HCM): voh.com.vn | Sometimes | The programme account; VOH publishes weekly donor lists per case |
| Dân trí, Tấm lòng nhân ái: dantri.com.vn/tam-long-nhan-ai.htm | Sometimes | The newspaper's account with the case number (mã số) |
| VTC News, Lá lành đùm lá rách: vtcnews.vn/la-lanh-dum-la-rach-269.html | Sometimes | The newspaper's account; weekly donor lists |
| VietNamNet charity pages | Sometimes | The newspaper's account; reporters deliver the money |
| VnExpress, Tuổi Trẻ, Thanh Niên and provincial papers (Báo Cần Thơ, Báo Gia Lai…) | Sometimes | As the article says |
| GiveNow (givenow.vn/du-an/) and Trái tim MoMo campaigns by registered funds | Photos on their page | The fund's official page or app |
| Save Vietnam's Wildlife, FOUR PAWS, other registered charities | Yes, on their channels | Their official donation page |

Never use social-media posts, screenshots, reposts, or accounts that only appear in comments.

### Videos and images

- **Video:** embed only a YouTube video posted on the programme's or organisation's **own official channel**, by its 11-character id in `video`, with `vc` naming the channel (e.g. `["Video chính thức của chương trình Cặp lá yêu thương trên kênh VTV.", "Official video by Cặp lá yêu thương on VTV's channel."]`). Never re-upload or download videos.
- **Images:** press and charity photos belong to their owners, so we do not copy them onto the site. The card links to the real photos on the source page ("Xem ảnh thật"), and can carry one of our own ink-wash illustrations (`ph`). Only use a photo directly if its owner has given permission or it has an open licence (e.g. Wikimedia Commons CC BY), and record the credit in `art`.

## Rules that protect the people giving

- **Copy account numbers exactly** from the official page, digits only, and say where it came from in `account.src`. If the source gives no account, use `account.no` to explain how the source says to help (phone line, case number, donation page).
- The bank name in `account.b` must be one of the names in `data/banks.js` (that list gives the QR code its bank).
- Name people exactly as the source does. Never publish schools, home addresses or phone numbers of families.
- Set `checked` to the date the account was compared with the source.
- If a story is older than a few months, add a `w` note telling readers to check with the source first.

## Fields

Common to every entry

| Field | Meaning |
|---|---|
| `key` | Unique id. `f-<s>` for a Mái Ấm family, `o-<slug from u>` for a fund, `s-<id>` for other stories. Lowercase letters, digits and dashes only; never change it once live (map dots and lì xì choices point to it). |
| `type` | `family`, `fund` or `story` |
| `vi`, `en` | `[title, story, what they need]`. Paragraphs separated by `\n`. Warm, plain, human; about the person, not about us. |
| `province` | Where they live (any of the 34 provinces, old province names also work). Puts them on the map and enables "Tôi đã giúp". Families use `p` instead. |
| `account` | `{h: holder, r: [relation vi, en], n: digits, b: bank, src: [source vi, en]}` or `{no: [how to help vi, en], tel?: phone}` |
| `ph`, `art` | Optional ink-wash illustration (`img/<ph>.svg`, caption in `art`) and the small stamp drawing used in the journal. |
| `done` | `1` when the source says they have been helped. |
| `checked` | `YYYY-MM-DD` the account was last compared with the source. |
| `date` | `YYYY-MM-DD` the source published or aired the story. The site groups letters by this week ("Tuần này", "Tuần trước", …); stories older than six weeks go under "Trước đó". |
| `video`, `vc` | Optional official YouTube video id for any story, and `[caption vi, caption en]` naming the channel (families use the show caption automatically). |
| `tet` | Optional `{w: ["phrase vi", "phrase en"]}` used on the Tết card, e.g. "bà Ngô Thị Thương ở Đà Nẵng". Defaults to "<name> ở <province>". |

Mái Ấm families (`type: "family"`): `ep` (episode number, must exist in `episodes`), `g` (`boy`/`girl`), `a` (age), `p` (province), `s` (slug), `nm` (full name), `b` (bank), `video` (11-character YouTube id of the child's clip). Add the episode to `episodes` as `{n, y}` first.

Funds (`type: "fund"`): `u` (official project link), `nm`, `o` ([organiser vi, en]), `a` (raised, million đồng), `b` (goal, million đồng).

Other stories (`type: "story"`): `id`, `n` (display name, e.g. "Bà Lê Thị Hường"), `m` ([meta line vi, en] like "gần 70 tuổi, Cần Thơ · Báo Cần Thơ, 3/2026"), `u` (source link), `cat` (any of `vendor`, `elder`, `animal`, `child`), optional `go` (official donation page), `g` (Google Maps search for where a vendor sells), `w` (note to readers).
