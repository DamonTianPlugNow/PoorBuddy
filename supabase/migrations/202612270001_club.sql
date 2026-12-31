begin;
create schema club_private;
revoke all on schema club_private from public, anon, authenticated;
grant usage on schema club_private to authenticated;

create table club_private.reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.club_applications (
  id uuid primary key default gen_random_uuid(),
  applicant uuid not null default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 40 and display_name ~ '[^[:space:]]'),
  direction text not null check (length(direction) between 1 and 120 and direction ~ '[^[:space:]]'),
  contribution text not null check (length(contribution) between 1 and 1500 and contribution ~ '[^[:space:]]'),
  links text[] not null default '{}',
  project_note text not null default '' check (length(project_note)<=3000),
  consent boolean not null check (consent),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  submitted_at timestamptz not null default now(),
  check (length(display_name)<=40),
  check (cardinality(links) between 0 and 8 and coalesce(array_ndims(links),1)=1),
  check (cardinality(links)>0 or project_note ~ '[^[:space:]]'),
  unique (id,status)
);
create unique index club_one_active on public.club_applications(applicant) where status <> 'rejected';
create index club_history on public.club_applications(applicant,submitted_at desc);
create index club_review_queue on public.club_applications(submitted_at,id) where status='pending';
create table club_private.decisions (
  application_id uuid primary key references public.club_applications(id) on delete cascade,
  reviewer uuid not null,
  decision text not null check (decision in ('approved','rejected')),
  rationale text not null check (length(rationale) between 1 and 500 and rationale ~ '[^[:space:]]'),
  decided_at timestamptz not null default clock_timestamp()
);
-- Only the allowlisted fields cross the publication boundary.
create table public.club_profiles (
  id uuid primary key,
  status text not null default 'approved' check(status='approved'),
  display_name text not null, direction text not null, contribution text not null, links text[] not null,
  foreign key (id,status) references public.club_applications(id,status) on delete cascade
);
alter table club_private.reviewers enable row level security;
alter table club_private.decisions enable row level security;
alter table public.club_applications enable row level security;
alter table public.club_profiles enable row level security;
revoke all on club_private.reviewers,club_private.decisions,public.club_applications,public.club_profiles from public,anon,authenticated;
grant select on public.club_profiles to anon,authenticated;
grant select on public.club_applications to authenticated;
grant insert(display_name,direction,contribution,links,project_note,consent) on public.club_applications to authenticated;
create policy approved_only on public.club_profiles for select to anon, authenticated using (status='approved');

create function club_private.acceptable_submission(items text[]) returns boolean
language sql stable security definer set search_path='' as $$
  select cardinality(items) between 0 and 8 and exists(select 1 from auth.identities where user_id=auth.uid() and provider in ('github','google','linkedin_oidc'))
    and not exists (
      select 1 from unnest(items) as t(link) where link is null or length(link)>1024
        or link !~ '^https://[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?([.][a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+([/?#][^[:space:][:cntrl:]]*)?$'
        or strpos(link,chr(92))>0
    )
$$;
create function club_private.can_review() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from club_private.reviewers where user_id=auth.uid())
$$;
create policy submit_own on public.club_applications for insert to authenticated
  with check (applicant=(select auth.uid()) and status='pending' and club_private.acceptable_submission(links));
create policy read_own on public.club_applications for select to authenticated
  using (applicant=(select auth.uid()));
create policy review_pending on public.club_applications for select to authenticated
  using (status='pending' and (select club_private.can_review()));

create function public.club_is_reviewer() returns boolean language sql stable security invoker set search_path=''
  as $$ select club_private.can_review() $$;

create function club_private.decide(target uuid, outcome text, reason text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  entry public.club_applications%rowtype;
begin
  -- Lock membership until commit so revocation and a decision cannot interleave.
  perform 1 from club_private.reviewers where user_id=actor for share;
  if not found then raise exception 'Not a reviewer' using errcode='42501'; end if;
  if outcome is null or outcome not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  update public.club_applications set status=outcome
    where id=target and status='pending' and applicant<>actor returning * into entry;
  if not found then raise exception 'Application unavailable' using errcode='42501'; end if;
  insert into club_private.decisions(application_id,reviewer,decision,rationale)
    values (target,actor,outcome,reason);
  if outcome='approved' then
    insert into public.club_profiles(id,display_name,direction,contribution,links)
      values(entry.id,entry.display_name,entry.direction,entry.contribution,entry.links);
  end if;
end $$;
create function public.club_review(target uuid, outcome text, reason text)
returns void language sql security invoker set search_path='' as $$
  select club_private.decide(target,outcome,reason)
$$;
revoke all on all functions in schema club_private from public,anon,authenticated;
grant execute on function club_private.acceptable_submission(text[]),
  club_private.can_review(),club_private.decide(uuid,text,text) to authenticated;
revoke all on function public.club_review(uuid,text,text),public.club_is_reviewer() from public,anon,authenticated;
grant execute on function public.club_review(uuid,text,text),public.club_is_reviewer() to authenticated;
notify pgrst, 'reload schema';
commit;
