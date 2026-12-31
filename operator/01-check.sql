-- Read only. Replace both NULLs locally in the SQL editor, only after authorization.
-- Inputs: Auth user UUID and numeric GitHub user ID, not identities.id or a login name.
with target as (select NULL::uuid as uid, NULL::text as github_id)
select
  coalesce(t.github_id ~ '^[1-9][0-9]*$',false) and t.uid is not null as inputs_present,
  exists(select 1 from auth.users u where u.id=t.uid and u.deleted_at is null
    and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=now())) as active_account,
  exists(select 1 from auth.identities i where i.user_id=t.uid
    and i.provider='github' and i.provider_id=t.github_id) as exact_github_match,
  (select count(*) from auth.identities i where i.user_id=t.uid) as identity_count,
  exists(select 1 from club_private.reviewers where user_id=t.uid) as target_has_access,
  (select count(*) from club_private.reviewers) as reviewer_count
from target t;
