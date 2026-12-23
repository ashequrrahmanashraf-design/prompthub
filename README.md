# PromptHub: go-live steps (all free)
1. Supabase: create project, SQL Editor > run schema.sql (set your admin Gmail first).
2. Supabase > Authentication > Emails > SMTP Settings: enable custom SMTP (the built-in mailer only reaches your own team and allows 2 emails/hour). Keep "Confirm email" ON.
3. Put Project URL + anon key in config.js.
4. Upload the files to a GitHub repository.
5. Deploy the repository on Cloudflare Pages (no build command, output directory = /).
6. Supabase > Authentication > URL Configuration: Site URL = your live address.
7. Register with the admin Gmail, confirm the email, log in, open Explore > Admin Dashboard.
Free-plan limits: files up to 50 MB, 1 GB storage, 5 GB bandwidth/month; a free Supabase project pauses after 1 week without any activity.
