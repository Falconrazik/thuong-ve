# Connecting Thương Về to Supabase (free)

This turns on: the shared live map, love letters, and lì xì notifications
(the sender's list updates by itself, plus an optional email).

Never share your database password, the `service_role` key or any `sb_secret_…` key.
The only things to send are the **Project URL** and the **publishable key**
(`sb_publishable_…`, called the "anon" key on older projects).

## A. Create the project (about 5 minutes)
1. Go to https://supabase.com → Start your project → sign in with GitHub.
2. New project → name `thuong-ve`, region **Southeast Asia (Singapore)**,
   make a database password and keep it somewhere safe → Create.
3. Left menu → **SQL Editor** → New query. Open `supabase.sql` from this repo,
   replace all 6 copies of `YOUR_ADMIN_EMAIL` with your own email, paste it all → **Run**.
4. Left menu → **Authentication → Users → Add user**: your email (this is the admin
   who approves letters on `admin.html`).
5. **Authentication → URL Configuration**:
   - Site URL: `https://thuongve.org/`
   - Redirect URLs → add `https://thuongve.org/admin.html`
6. **Project Settings → API Keys**: copy the **Project URL** and the **publishable key**.
   Send those two to Claude (or put them in `config.js` yourself).

## B. Email notifications for lì xì (about 10 minutes, optional)
7. Go to https://www.brevo.com → free account (300 emails/day).
   **Senders, domains & IPs → Senders → Add a sender** with the email you want
   notifications to come from, and confirm the verification email.
8. Brevo → **SMTP & API → API keys → Generate a new API key**. Copy it.
9. Supabase → **Edge Functions → Deploy a new function → Via editor**.
   Name it `lixi-notify`, paste the code from
   `supabase/functions/lixi-notify/index.ts`, and **turn off "Verify JWT"**. Deploy.
10. Supabase → **Edge Functions → Secrets**, add:
    - `BREVO_API_KEY` = the key from step 8
    - `SENDER_EMAIL` = the sender you verified in step 7
    - `SENDER_NAME` = `Thương Về`
    - `WEBHOOK_SECRET` = any long random text (for example 40 random letters and numbers)
11. Supabase → **Database → Webhooks → Create a new hook**:
    - Name `lixi_chosen`, table `lixi`, event **Insert**
    - Type **HTTP Request**, method POST,
      URL `https://<your-project>.supabase.co/functions/v1/lixi-notify`
    - HTTP headers: add `x-webhook-secret` = the same text as `WEBHOOK_SECRET`
    - Create.
12. Test: make a Tết card with your own email, open it in another browser, choose a family.
    The email should arrive within a minute (check Spam the first time).

## C. Weekly letter sign-up (about 10 minutes)
Readers type their email on the "Mỗi tuần, ba câu chuyện" section and are added
straight to your Brevo list. Supabase never keeps the address: the row is deleted
once Brevo has it.

13. Supabase → **SQL Editor**: run `supabase.sql` again (safe to re-run). It adds the
    `newsletter_signup` table.
14. Brevo → **Contacts → Lists → Create a list**, name it `Thư hằng tuần`.
    Note its **ID** (the number next to the name). Optional: a second list for English readers.
15. Supabase → **Edge Functions → Deploy a new function → Via editor**.
    Name it `newsletter`, paste `supabase/functions/newsletter/index.ts`,
    **turn off "Verify JWT"**, Deploy.
16. Supabase → **Edge Functions → Secrets**, add:
    - `NEWSLETTER_LIST_ID` = the list ID from step 14
    - `NEWSLETTER_LIST_ID_EN` = the English list ID (optional)
    (`BREVO_API_KEY` and `WEBHOOK_SECRET` are already there.)
17. Supabase → **Database → Webhooks → Create a new hook**:
    - Name `newsletter_signup`, table `newsletter_signup`, event **Insert**
    - HTTP Request, POST, URL `https://<your-project>.supabase.co/functions/v1/newsletter`
    - Header `x-webhook-secret` = the same text as `WEBHOOK_SECRET`
18. Test: enter your email on thuongve.org/#letter. Within a minute the address shows
    in the Brevo list. If not, check Edge Functions → newsletter → Logs.
19. To send the letter: Brevo → **Campaigns → Create an email campaign**, pick the list.
    Brevo adds the unsubscribe link for you.

## D. Send the weekly letter every Saturday (about 10 minutes)
Every Saturday at 7:00 Vietnam time, Supabase builds the letter from the newest
episode in `data/stories.js` (its three families) and sends it to the Brevo list as a
campaign. Each episode is sent once. If no new episode was added that week, nothing
is sent, so add the new stories to the site before Saturday morning.

20. Supabase → **Edge Functions → Deploy a new function → Via editor**. Name it
    `weekly-letter`, paste `supabase/functions/weekly-letter/index.ts`, then add a
    second file named `letter.ts` and paste `supabase/functions/weekly-letter/letter.ts`.
    **Turn off "Verify JWT"**, Deploy. It uses the secrets you already have.
21. Send yourself a test. In a terminal:
    ```
    curl -X POST "https://<your-project>.supabase.co/functions/v1/weekly-letter?test=you@email.com" \
      -H "x-webhook-secret: <WEBHOOK_SECRET>"
    ```
    Use `?preview=1` instead to get the letter as a web page, and add `&lang=en` for English.
22. Supabase → **SQL Editor**: open `supabase/weekly-letter-cron.sql`, put your
    `WEBHOOK_SECRET` where it says `PASTE_WEBHOOK_SECRET`, run it. That creates the
    log table and the Saturday schedule.
23. To see past runs: `select * from cron.job_run_details order by start_time desc limit 5;`
    Sent letters also show in Brevo → Campaigns.

New illustrations need an email copy (email apps do not show SVG). After adding stories,
run `python3 tools/build_mail_art.py` and commit `img/mail/`. `python3 tools/check_stories.py`
(also run on every push) fails if a story's email picture is missing.

## Deploying from a terminal instead

With the [Supabase CLI](https://supabase.com/docs/guides/cli) linked to the project
(`supabase link --project-ref <ref>`), one command deploys a function and its files:

```
supabase functions deploy weekly-letter --no-verify-jwt
supabase functions deploy newsletter --no-verify-jwt
supabase functions deploy lixi-notify --no-verify-jwt
```

