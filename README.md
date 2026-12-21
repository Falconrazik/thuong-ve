# Thương Về

**[thuongve.org](https://thuongve.org)** collects real stories of people in Vietnam who need help, each one published by a named official source, and shows how to give to them directly. No money passes through the site.

![Homepage on desktop](docs/home.jpg)

![Homepage and Tết card page on a phone](docs/phones.jpg)

## What it does

- **Stories.** 56 people, families and animals, plus 3 funds, each with the official video or photo, the province, and the giving details copied from the source. Vietnamese and English.
- **Map and giving journal.** Visitors can mark that they helped, and the map shows where help came from. Only a story key, a city and an optional amount are stored.
- **Lì xì Thương (Tết cards).** Make a Lunar New Year card that gives the recipient a choice of which family to help. The sender can be emailed when the recipient chooses.
- **Weekly letter.** Three new stories every Saturday at 7:00 Vietnam time, sent automatically.
- **Love letters.** Visitors write short notes. They are hidden until an admin approves them.

## How it is built

The site is static HTML, CSS and vanilla JavaScript on GitHub Pages, with no build step and no framework. Supabase provides the database and three serverless functions.

```mermaid
flowchart LR
  B[Browser] -->|static files| GP[GitHub Pages]
  B -->|publishable key, row-level security| DB[(Supabase Postgres)]
  DB -->|database webhook| N[newsletter fn]
  DB -->|database webhook| L[lixi-notify fn]
  C[pg_cron, Sat 00:00 UTC] --> W[weekly-letter fn]
  N --> BR[Brevo]
  L --> BR
  W --> BR
  W -->|reads| GP
```

| Part | Where | Notes |
|---|---|---|
| Pages | `index.html`, `tet.html`, `letters.html`, `about.html`, `admin.html` | Each page is one file. The header is shared through `nav.css` and `nav.js`. Fonts are self-hosted (`fonts/`). Light and dark themes. Tested at 390px wide first. |
| Story data | `data/stories.js` | The single source for every page, the map, the Tết cards and the email. See [STORIES.md](STORIES.md). |
| Database | `supabase.sql`, `supabase/migrations/` | Every table has row-level security. Safe to re-run. |
| Functions | `supabase/functions/` | Deno, TypeScript, one file each so they can be pasted into the Supabase editor. The weekly letter's `pick` and `build` are pure functions with unit tests. |
| Schedule | `supabase/weekly-letter-cron.sql` | pg_cron calls the weekly letter. Its secret is kept in Supabase Vault. |
| Tools | `tools/` | `check_stories.py` validates the data. `build_tet.py` rebuilds the Tết card data and share pages. `build_mail_art.py` turns the SVG drawings into JPEGs for email. |

## Security and privacy

- **The key in `config.js` is meant to be public.** It is Supabase's publishable key. What it can do is limited by the policies in `supabase.sql`:
  - `checkins`: anyone can add or read. Rows hold a story key, a city and an amount, nothing that identifies a person.
  - `letters`: anyone can add one as pending; only approved letters can be read; only the admin can approve or delete.
  - `lixi`: a random card id and the chosen story key.
  - `cards`: anyone can save a card, but nobody can list them. A card is read only by its id, through the `get_card` function.
  - `lixi_notify` and `newsletter_signup`: insert only. The browser can never read an email address back. The functions read the row with the secret key, pass it to Brevo, then delete it.
- **Functions check a shared secret** (`x-webhook-secret`) with a constant-time comparison, and return a generic error without internal details.
- **No secrets in the repo.** API keys live in Supabase function secrets and Vault.
- **User text is escaped** before it is put into HTML, both on the pages and in emails.
- **The admin page** signs in with Supabase Auth and loads supabase-js pinned to one version with Subresource Integrity.

To report a security problem, please email lienhe@thuongve.org instead of opening a public issue.

## Running it locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

The pages talk to the live Supabase project through `config.js`. Point it at your own project to test writes. [SETUP-SUPABASE.md](SETUP-SUPABASE.md) sets up a project from scratch.

Checks, also run on every push by [GitHub Actions](.github/workflows/check.yml):

```sh
python3 tools/check_stories.py              # story data: keys, links, bank accounts, email pictures
deno check supabase/functions/*/index.ts     # type-check the functions
deno test supabase/functions/                # unit tests for the weekly letter
```

## Adding stories

Edit `data/stories.js`, then run `python3 tools/check_stories.py` and `python3 tools/build_tet.py`. If you added a drawing, also run `python3 tools/build_mail_art.py`. A person checks every account number against its source before merging. The full routine and the source rules are in [STORIES.md](STORIES.md).

## License

The code is under the [MIT License](LICENSE). Story text, photos and videos belong to their original sources and are not covered by it.
