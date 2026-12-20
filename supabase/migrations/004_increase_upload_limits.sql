-- SmartStudy Migration 004
-- Additive hardening. Migration 003 is already applied; do not recreate it.
-- Review, then apply once in the Supabase SQL Editor.

begin;

-- Increase bucket limits without changing bucket visibility or existing MIME allowlists.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'revision-docs')
     or not exists (select 1 from storage.buckets where id = 'past-papers')
     or not exists (select 1 from storage.buckets where id = 'thumbnails') then
    raise exception 'Expected SmartStudy Storage buckets are missing; no limits were changed.';
  end if;
end
$$;

update storage.buckets set file_size_limit = 52428800 where id in ('revision-docs', 'past-papers');
update storage.buckets set file_size_limit = 5242880 where id = 'thumbnails';

-- Username lookup must never be callable by browser/anonymous roles.
revoke all on function public.resolve_login_email(text) from public, anon, authenticated;
grant execute on function public.resolve_login_email(text) to service_role;

-- Registration/profile pages no longer need a public username-availability oracle.
revoke all on function public.is_username_available(text) from public, anon, authenticated;

-- Persistent per-IP rate limiting for the unauthenticated username-login endpoint.
create table if not exists public.username_login_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.username_login_rate_limits enable row level security;
revoke all on public.username_login_rate_limits from public, anon, authenticated;

create or replace function public.consume_username_login_attempt(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := now();
  v_started timestamptz;
  v_count integer;
begin
  if auth.role() <> 'service_role' or p_key is null or length(p_key) <> 64 then
    return false;
  end if;

  insert into public.username_login_rate_limits(rate_key, window_started_at, attempt_count, updated_at)
  values (p_key, v_now, 1, v_now)
  on conflict (rate_key) do update
    set window_started_at = case
          when public.username_login_rate_limits.window_started_at <= v_now - interval '5 minutes'
          then v_now else public.username_login_rate_limits.window_started_at end,
        attempt_count = case
          when public.username_login_rate_limits.window_started_at <= v_now - interval '5 minutes'
          then 1 else public.username_login_rate_limits.attempt_count + 1 end,
        updated_at = v_now
  returning window_started_at, attempt_count into v_started, v_count;

  -- Opportunistic cleanup; entries older than a day no longer contribute to rate limiting.
  delete from public.username_login_rate_limits
  where updated_at < v_now - interval '1 day';

  return v_count <= 10;
end;
$function$;

revoke all on function public.consume_username_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_username_login_attempt(text) to service_role;

commit;
