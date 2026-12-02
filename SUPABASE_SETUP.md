# Supabase setup

The frontend uses the publishable key only. Never put a database password or
service-role key in a `VITE_*` variable or browser code.

1. Rotate the database password that was shared in chat. The app does not use a
   database password.
2. The local `.env.local` contains the project's URL and publishable key. It is
   ignored by Git. Copy `.env.example` for another environment and fill it with
   that project's values. Restart Vite after changing environment variables.
3. Apply every SQL file in `supabase/migrations/` in filename order in the
   Supabase SQL Editor. These migrations create the tables and row-level
   security policies, configure the private `aadhaar-cards` storage bucket for
   historical identity documents,
   grant the bank-management function only the table permissions it needs, and
   add admin approval for bank-submitted FD plans and allow users or their
   bank to delete enquiries along with their uploaded document. The latest
   migrations grant banks and admins their allowed ad-request deletion
   permissions, allow admins to delete enquiries and identity documents for
   confirmed bulk-delete actions, and sync verified auth-email changes to the
   profile record. Advertisement requests require a bank-uploaded payment
   screenshot, support private image/video creatives, and prevent admin
   approval without a stored payment proof. Profile names are saved as
   user-owned Auth metadata.
   The latest ad-storage migration qualifies storage object names in RLS
   subqueries so they are not confused with bank names.
   FD plan deletion is covered by the FD-plan workflow migration.
   Existing plans remain approved; new plans stay hidden from users until
   approved. New enquiries do not require or upload an Aadhaar document;
   older enquiries can retain and display previously uploaded documents.
4. In Supabase Auth, enable email/password and Google providers. For Google,
   configure the OAuth client ID and secret, add the Supabase callback URL
   shown in the Google provider settings to Google Cloud's authorized redirect
   URIs, and add the local and deployed app URLs to Supabase's allowed redirect
   URLs. For local development, allow both `http://localhost:5173/**` and
   `http://127.0.0.1:5173/**` if you use both hostnames. Google sign-in creates
   or signs in a user without an email confirmation message. Configure email
   SMTP delivery for external users, check Auth logs/rate limits when
   confirmation messages are missing, and wait before retrying after a rate
   limit error. Enquiries collect a contact number without SMS verification.
5. Create the single admin identity through user signup, confirm its email, and
   promote it in the SQL Editor (replace the address):

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'admin@example.com';
   ```

   Only promote the intended administrator account.
6. Deploy `supabase/functions/admin-manage-bank/index.ts` with the Supabase
   CLI (`supabase login`, `supabase link --project-ref yfehylhnbbvwjzrzxfeg`,
   then `supabase functions deploy admin-manage-bank`). Supabase supplies the
   function's `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`, and
   `SUPABASE_SECRET_KEYS` environment values. The function uses each key
   dictionary's `default` entry and falls back to the deprecated legacy
   `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` values when necessary.
   Keep secret keys exclusively in Supabase; optionally set `CORS_ORIGIN` to
   the exact deployed frontend origin.
7. Restart the frontend and sign in. The admin can now create bank logins;
   bank users cannot self-register.
8. In the admin dashboard, open **Ad requests** and upload the payment QR image.
   Banks will see it when they create an ad request and must attach a payment
   screenshot before submitting. Admins can review the proof and creative
   media; only requests with a stored payment screenshot can be approved.
