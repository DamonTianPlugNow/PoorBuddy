-- Independent of current provider links, so a compromised or unlinked account can be revoked.
do $$
declare
  candidate uuid := NULL;
begin
  if candidate is null then raise exception 'Original verified UUID required'; end if;
  delete from club_private.reviewers where user_id=candidate;
  if not found then raise exception 'No such reviewer'; end if;
end $$;
