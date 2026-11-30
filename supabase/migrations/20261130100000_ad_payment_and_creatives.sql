alter table public.ad_requests
  add column if not exists payment_proof_path text;

create table if not exists public.ad_request_media (
  id uuid primary key default gen_random_uuid(),
  ad_request_id uuid not null references public.ad_requests (id) on delete cascade,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image', 'video')),
  content_type text not null,
  created_at timestamptz not null default now(),
  check (
    (media_type = 'image' and content_type in ('image/jpeg', 'image/png', 'image/webp'))
    or (media_type = 'video' and content_type in ('video/mp4', 'video/webm'))
  )
);

alter table public.ad_request_media enable row level security;

grant select, insert, delete on public.ad_request_media to authenticated;

drop policy if exists "Bank owners and admins can read ad media" on public.ad_request_media;
create policy "Bank owners and admins can read ad media"
  on public.ad_request_media for select to authenticated
  using (
    (select public.current_user_is_admin())
    or exists (
      select 1
      from public.ad_requests a
      join public.banks b on b.id = a.bank_id
      where a.id = ad_request_id and b.owner_user_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.ad_requests a
      where a.id = ad_request_id and a.status = 'approved'
    )
  );

drop policy if exists "Bank owners can add media to their ad requests" on public.ad_request_media;
create policy "Bank owners can add media to their ad requests"
  on public.ad_request_media for insert to authenticated
  with check (
    exists (
      select 1
      from public.ad_requests a
      join public.banks b on b.id = a.bank_id
      where a.id = ad_request_id
        and b.owner_user_id = (select auth.uid())
        and a.status = 'pending'
        and storage_path like b.id::text || '/' || a.id::text || '/%'
    )
  );

drop policy if exists "Bank owners and admins can delete ad media" on public.ad_request_media;
create policy "Bank owners and admins can delete ad media"
  on public.ad_request_media for delete to authenticated
  using (
    (select public.current_user_is_admin())
    or exists (
      select 1
      from public.ad_requests a
      join public.banks b on b.id = a.bank_id
      where a.id = ad_request_id and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Bank owners can request ads for their plans" on public.ad_requests;
create policy "Bank owners can request ads for their plans"
  on public.ad_requests for insert to authenticated
  with check (
    status = 'pending'
    and
    payment_proof_path like bank_id::text || '/' || id::text || '/%'
    and exists (
      select 1 from public.banks
      where id = bank_id and owner_user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.fd_plans
      where id = fd_plan_id and bank_id = ad_requests.bank_id
    )
  );

create or replace function public.require_ad_payment_proof()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    if new.payment_proof_path is null
      or new.payment_proof_path not like new.bank_id::text || '/' || new.id::text || '/%'
      or not exists (
        select 1
        from storage.objects
        where bucket_id = 'ad-payment-proofs'
          and name = new.payment_proof_path
      )
    then
      raise exception 'A valid payment screenshot is required before approving an advertisement.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.require_ad_payment_proof() from public, anon, authenticated;

drop trigger if exists require_ad_payment_proof_before_insert on public.ad_requests;
create trigger require_ad_payment_proof_before_insert
  before insert on public.ad_requests
  for each row execute function public.require_ad_payment_proof();

drop trigger if exists require_ad_payment_proof_before_approval on public.ad_requests;
create trigger require_ad_payment_proof_before_approval
  before update of status, payment_proof_path on public.ad_requests
  for each row execute function public.require_ad_payment_proof();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('ad-payment-qr', 'ad-payment-qr', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('ad-payment-proofs', 'ad-payment-proofs', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('ad-creatives', 'ad-creatives', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Authenticated users can view admin payment QR" on storage.objects;
create policy "Authenticated users can view admin payment QR"
  on storage.objects for select to authenticated
  using (bucket_id = 'ad-payment-qr' and name = 'current-qr');

drop policy if exists "Admins can manage admin payment QR" on storage.objects;
create policy "Admins can manage admin payment QR"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'ad-payment-qr'
    and name = 'current-qr'
    and (select public.current_user_is_admin())
  )
  with check (
    bucket_id = 'ad-payment-qr'
    and name = 'current-qr'
    and (select public.current_user_is_admin())
  );

drop policy if exists "Bank owners can upload ad payment proofs" on storage.objects;
create policy "Bank owners can upload ad payment proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ad-payment-proofs'
    and exists (
      select 1 from public.banks b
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
        select 1 from public.banks b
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
      select 1 from public.banks b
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
