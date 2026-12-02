drop policy if exists "Users banks and admins can read ad creatives" on storage.objects;
create policy "Users banks and admins can read ad creatives"
  on storage.objects for select to authenticated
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
      or exists (
        select 1
        from public.ad_requests a
        where a.id::text = (storage.foldername(storage.objects.name))[2]
          and a.bank_id::text = (storage.foldername(storage.objects.name))[1]
          and a.status = 'approved'
      )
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
        where a.id::text = (storage.foldername(storage.objects.name))[2]
          and a.bank_id::text = (storage.foldername(storage.objects.name))[1]
          and a.payment_proof_path = storage.objects.name
          and exists (
            select 1
            from public.banks b
            where b.id = a.bank_id
              and b.owner_user_id = (select auth.uid())
          )
      )
    )
  );
