-- Manual, not a migration. Require explicit approval of this project, both IDs and scope.
do $$
declare
  candidate uuid := NULL;
  github_id text := NULL;
begin
  if candidate is null or github_id is null or github_id !~ '^[1-9][0-9]*$' then
    raise exception 'Both verified identifiers required';
  end if;
  lock table club_private.reviewers in share row exclusive mode;
  if exists(select 1 from club_private.reviewers) then raise exception 'Reviewer already exists'; end if;
  if not exists (select 1 from auth.users u where u.id=candidate and u.deleted_at is null
     and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=now())) then
    raise exception 'Missing or inactive user';
  end if;
  if (select count(*) from auth.identities i where i.user_id=candidate) <> 1
     or not exists(select 1 from auth.identities i where i.user_id=candidate
                   and i.provider='github' and i.provider_id=github_id) then
    raise exception 'Require a single matching GitHub identity';
  end if;
  insert into club_private.reviewers(user_id) values(candidate);
end $$;
