drop policy if exists "Users, their bank, and admins can read identity documents"
  on storage.objects;
create policy "Users, their bank, and admins can read identity documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'aadhaar-cards'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.current_user_is_admin())
      or exists (
        select 1
        from public.enquiries e
        join public.banks b on b.id = e.bank_id
        where e.aadhaar_path = storage.objects.name
          and b.owner_user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Bank owners can delete their enquiry documents"
  on storage.objects;
create policy "Bank owners can delete their enquiry documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'aadhaar-cards'
    and exists (
      select 1
      from public.enquiries e
      join public.banks b on b.id = e.bank_id
      where e.aadhaar_path = storage.objects.name
        and b.owner_user_id = (select auth.uid())
    )
  );
