-- ============================================================
-- Fix ad_requests INSERT RLS policies
-- ============================================================
-- Bug: migration 20261130100000 dropped the wrong policy name
-- ("Bank owners can request ads for their plans"), but migration
-- 20261127152000 had already renamed it to "Bank owners can
-- request ads for approved plans". So the old policy survived,
-- leaving two conflicting INSERT policies active.
--
-- Fix: drop every INSERT policy on ad_requests and recreate one
-- correct policy that checks all constraints.

drop policy if exists "Bank owners can request ads for their plans" on public.ad_requests;
drop policy if exists "Bank owners can request ads for approved plans" on public.ad_requests;
drop policy if exists "Bank owners can request ads for their approved plans" on public.ad_requests;

create policy "Bank owners can request ads for their approved plans"
  on public.ad_requests for insert to authenticated
  with check (
    status = 'pending'
    and payment_proof_path like bank_id::text || '/' || id::text || '/%'
    and exists (
      select 1 from public.banks
      where id = bank_id and owner_user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.fd_plans
      where id = fd_plan_id
        and bank_id = ad_requests.bank_id
        and status = 'approved'
    )
  );

-- ============================================================
-- Fix storage INSERT policies for ad-payment-proofs
-- ============================================================
-- Bug: the previous fix used `name LIKE b.id::text || '/%'`
-- inside an EXISTS subquery on public.banks. But `banks` also
-- has a `name` column, so PostgreSQL resolved `name` to
-- banks.name (the bank's display name) instead of
-- storage.objects.name (the file path). The check always failed.
--
-- Fix: use storage.foldername(name) OUTSIDE the subquery where
-- `name` unambiguously refers to storage.objects.name.

drop policy if exists "Bank owners can upload ad payment proofs" on storage.objects;
create policy "Bank owners can upload ad payment proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ad-payment-proofs'
    and (storage.foldername(name))[1] in (
      select b.id::text
      from public.banks b
      where b.owner_user_id = (select auth.uid())
    )
  );

-- ============================================================
-- Fix storage INSERT policies for ad-creatives
-- ============================================================
-- Same ambiguity fix as above.

drop policy if exists "Bank owners can upload ad creatives" on storage.objects;
create policy "Bank owners can upload ad creatives"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ad-creatives'
    and (storage.foldername(name))[1] in (
      select b.id::text
      from public.banks b
      where b.owner_user_id = (select auth.uid())
    )
  );
