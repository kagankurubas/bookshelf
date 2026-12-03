-- Public demo account: one user whose app_metadata.is_demo is the JSON
-- boolean true (only service_role can write app_metadata). Its credentials
-- ship in the client bundle, so every restriction lives here, not in the UI.

-- True only for a session whose JWT carries app_metadata.is_demo = true.
-- Compared as jsonb, so a missing key, false, a string "true", an anon
-- request (null JWT) and service_role all count as "not demo".
create or replace function public.is_demo_session()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' -> 'is_demo') = 'true'::jsonb, false);
$$;

-- Restrictive policies are ANDed with the permissive "Users manage own ..."
-- ones, so they only take writes away from demo sessions and change nothing
-- for anyone else. Reads stay as they are.
create policy "Demo session cannot insert libraries" on libraries
  as restrictive for insert with check (not public.is_demo_session());
create policy "Demo session cannot update libraries" on libraries
  as restrictive for update using (not public.is_demo_session()) with check (not public.is_demo_session());
create policy "Demo session cannot delete libraries" on libraries
  as restrictive for delete using (not public.is_demo_session());

create policy "Demo session cannot insert books" on books
  as restrictive for insert with check (not public.is_demo_session());
create policy "Demo session cannot update books" on books
  as restrictive for update using (not public.is_demo_session()) with check (not public.is_demo_session());
create policy "Demo session cannot delete books" on books
  as restrictive for delete using (not public.is_demo_session());

create policy "Demo session cannot insert book_libraries" on book_libraries
  as restrictive for insert with check (not public.is_demo_session());
create policy "Demo session cannot update book_libraries" on book_libraries
  as restrictive for update using (not public.is_demo_session()) with check (not public.is_demo_session());
create policy "Demo session cannot delete book_libraries" on book_libraries
  as restrictive for delete using (not public.is_demo_session());

create policy "Demo session cannot insert notes" on notes
  as restrictive for insert with check (not public.is_demo_session());
create policy "Demo session cannot update notes" on notes
  as restrictive for update using (not public.is_demo_session()) with check (not public.is_demo_session());
create policy "Demo session cannot delete notes" on notes
  as restrictive for delete using (not public.is_demo_session());

create policy "Demo session cannot insert ai_conversations" on ai_conversations
  as restrictive for insert with check (not public.is_demo_session());
create policy "Demo session cannot update ai_conversations" on ai_conversations
  as restrictive for update using (not public.is_demo_session()) with check (not public.is_demo_session());
create policy "Demo session cannot delete ai_conversations" on ai_conversations
  as restrictive for delete using (not public.is_demo_session());

create policy "Demo session cannot insert ai_messages" on ai_messages
  as restrictive for insert with check (not public.is_demo_session());
create policy "Demo session cannot update ai_messages" on ai_messages
  as restrictive for update using (not public.is_demo_session()) with check (not public.is_demo_session());
create policy "Demo session cannot delete ai_messages" on ai_messages
  as restrictive for delete using (not public.is_demo_session());

-- Rejects changes to the demo user's sign-in identity on every Auth path,
-- the Admin API included. Only these columns are compared, so GoTrue's own
-- bookkeeping on sign-in and refresh (last_sign_in_at, updated_at, tokens,
-- raw_app_meta_data) still goes through. Deleting the user stays possible:
-- the seed script's password rotation recreates it.
create or replace function public.protect_demo_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(old.raw_app_meta_data -> 'is_demo' = 'true'::jsonb, false) and (
    new.email is distinct from old.email
    or new.encrypted_password is distinct from old.encrypted_password
    or new.phone is distinct from old.phone
    or new.email_change is distinct from old.email_change
    or new.phone_change is distinct from old.phone_change
    or new.raw_user_meta_data is distinct from old.raw_user_meta_data
  ) then
    raise exception 'DEMO_ACCOUNT_LOCKED: the demo account cannot be changed';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_demo_user on auth.users;
create trigger protect_demo_user
  before update on auth.users
  for each row execute function public.protect_demo_user();

-- A second factor on the shared account would lock other visitors out.
create or replace function public.protect_demo_user_mfa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from auth.users u
    where u.id = new.user_id
      and coalesce(u.raw_app_meta_data -> 'is_demo' = 'true'::jsonb, false)
  ) then
    raise exception 'DEMO_ACCOUNT_LOCKED: the demo account cannot enroll MFA';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_demo_user_mfa on auth.mfa_factors;
create trigger protect_demo_user_mfa
  before insert on auth.mfa_factors
  for each row execute function public.protect_demo_user_mfa();

-- Trigger functions, never meant to be called directly.
revoke execute on function public.protect_demo_user() from public, anon, authenticated;
revoke execute on function public.protect_demo_user_mfa() from public, anon, authenticated;
