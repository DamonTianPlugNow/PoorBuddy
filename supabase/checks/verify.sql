-- Read-only inspection of metadata. No applicant records, identities or secrets.
-- Run as the database administrator after applying the migration. Expect all true.
with checks(item,ok) as (
  values
  ('RLS on all four tables', (select count(*)=4 and bool_and(relrowsecurity)
    from pg_class where oid in ('public.club_applications'::regclass,'public.club_profiles'::regclass,
      'club_private.reviewers'::regclass,'club_private.decisions'::regclass))),
  ('No direct private access', not exists (
    select from unnest(array['anon','authenticated']) roles(r)
    cross join unnest(array['club_private.reviewers','club_private.decisions']) tables(t)
    where has_any_column_privilege(r,t,'select,insert,update,references') or has_table_privilege(r,t,'delete,truncate,trigger'))),
  ('Applications inaccessible to anon',
    not has_any_column_privilege('anon','public.club_applications','select,insert,update,references')
    and not has_table_privilege('anon','public.club_applications','delete,truncate,trigger')),
  ('Authenticated application columns',
    has_table_privilege('authenticated','public.club_applications','select')
    and not has_table_privilege('authenticated','public.club_applications','update,delete,truncate,trigger')
    and not has_any_column_privilege('authenticated','public.club_applications','update')
    and (select array_agg(attname::text order by attname)=array['consent','contribution','direction','display_name','links','project_note']
      from pg_attribute where attrelid='public.club_applications'::regclass and attnum>0 and not attisdropped
      and has_column_privilege('authenticated',attrelid,attnum,'insert'))),
  ('Profiles read only', (select bool_and(has_table_privilege(r,'public.club_profiles','select')
    and not has_any_column_privilege(r,'public.club_profiles','insert,update')
    and not has_table_privilege(r,'public.club_profiles','delete,truncate,trigger')) from unnest(array['anon','authenticated']) roles(r))),
  ('Profile field allowlist', (select array_agg(attname::text order by attname)=array['contribution','direction','display_name','id','links','status']
     from pg_attribute where attrelid='public.club_profiles'::regclass and attnum>0 and not attisdropped)),
  ('Expected policy names only', (select array_agg(polname::text order by polname)=array['approved_only','read_own','review_pending','submit_own']
    from pg_policy where polrelid in ('public.club_applications'::regclass,'public.club_profiles'::regclass,
      'club_private.reviewers'::regclass,'club_private.decisions'::regclass))),
  ('Authenticated invoker RPCs only', (select count(*)=2 and bool_and(not prosecdef
     and not has_function_privilege('anon',oid,'execute') and has_function_privilege('authenticated',oid,'execute'))
    from pg_proc where pronamespace='public'::regnamespace and proname in ('club_review','club_is_reviewer'))),
  ('Restricted private helpers', (select count(*)=3 and bool_and(prosecdef and coalesce(proconfig @> array['search_path=""'],false)
     and not has_function_privilege('anon',oid,'execute') and has_function_privilege('authenticated',oid,'execute'))
    from pg_proc where pronamespace='club_private'::regnamespace))
)
select item,ok from checks order by item;
