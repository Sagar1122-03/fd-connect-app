grant usage on schema public to authenticated;
grant delete on public.ad_requests to authenticated;

drop policy if exists "Banks and admins can delete ad requests" on public.ad_requests;
create policy "Banks and admins can delete ad requests"
  on public.ad_requests for delete to authenticated
  using (
    (select public.current_user_is_admin())
    or exists (
      select 1
      from public.banks
      where id = ad_requests.bank_id and owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins can delete enquiries" on public.enquiries;
create policy "Admins can delete enquiries"
  on public.enquiries for delete to authenticated
  using ((select public.current_user_is_admin()));

drop policy if exists "Bank owners can delete their enquiry documents" on storage.objects;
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

drop policy if exists "Admins can delete identity documents" on storage.objects;
create policy "Admins can delete identity documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'aadhaar-cards'
    and (select public.current_user_is_admin())
  );
