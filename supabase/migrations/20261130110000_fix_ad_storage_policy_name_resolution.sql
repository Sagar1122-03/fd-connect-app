drop policy if exists "Bank owners can upload ad payment proofs" on storage.objects;
create policy "Bank owners can upload ad payment proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ad-payment-proofs'
    and exists (
      select 1
      from public.banks b
      where b.id::text = (storage.foldername(storage.objects.name))[1]
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Banks and admins can read ad payment proofs" on storage.objects;
create policy "Banks and admins can read ad payment proofs"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'ad-payment-proofs'
    and (
      (select public.current_user_is_admin())
      or exists (
        select 1
        from public.ad_requests a
        join public.banks b on b.id = a.bank_id
        where a.payment_proof_path = storage.objects.name
          and b.owner_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Banks and admins can delete ad payment proofs" on storage.objects;
create policy "Banks and admins can delete ad payment proofs"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ad-payment-proofs'
    and (
      (select public.current_user_is_admin())
      or exists (
        select 1
        from public.banks b
        where b.id::text = (storage.foldername(storage.objects.name))[1]
          and b.owner_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Bank owners can upload ad creatives" on storage.objects;
create policy "Bank owners can upload ad creatives"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ad-creatives'
    and exists (
      select 1
      from public.banks b
      where b.id::text = (storage.foldername(storage.objects.name))[1]
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Users banks and admins can read ad creatives" on storage.objects;
create policy "Users banks and admins can read ad creatives"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'ad-creatives'
    and (
      (select public.current_user_is_admin())
      or exists (
        select 1
        from public.ad_requests a
        join public.banks b on b.id = a.bank_id
        join public.ad_request_media m on m.ad_request_id = a.id
        where m.storage_path = storage.objects.name
          and (
            b.owner_user_id = (select auth.uid())
            or a.status = 'approved'
          )
      )
    )
  );

drop policy if exists "Banks and admins can delete ad creatives" on storage.objects;
create policy "Banks and admins can delete ad creatives"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ad-creatives'
    and (
      (select public.current_user_is_admin())
      or exists (
        select 1
        from public.banks b
        where b.id::text = (storage.foldername(storage.objects.name))[1]
          and b.owner_user_id = (select auth.uid())
      )
    )
  );
