-- Run after local-auth.sql + migration, in a disposable local DB only.
begin;
insert into auth.users select ('00000000-0000-4000-a000-00000000000'||n)::uuid from generate_series(1,4)n;
insert into auth.identities select id, case right(id::text,1) when '1' then 'google' when '2' then 'github' when '3' then 'linkedin_oidc' else 'email' end from auth.users;
insert into club_private.reviewers values ('00000000-0000-4000-a000-000000000003');
create function pg_temp.denied(q text) returns void language plpgsql as $$
begin execute q; raise exception 'unexpected success %',q;
exception when insufficient_privilege or unique_violation or check_violation then null;
end $$;
create function pg_temp.verify(ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'assertion failed'; end if; end $$;
set local role anon;
select pg_temp.denied('select * from public.club_applications');
select pg_temp.denied('select public.club_is_reviewer()');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000004';
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,project_note,consent) values('A','A','A','A',true)$q$);
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000001';
select pg_temp.verify(not club_is_reviewer());
select pg_temp.denied($q$insert into club_applications(applicant,display_name,direction,contribution,project_note,consent)
values ('00000000-0000-4000-a000-000000000002','A','A','A','A',true)$q$);
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,links,consent)
values ('A','A','A',array[null]::text[],true)$q$);
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,links,consent)
values ('A','A','A',array_fill('https://example.org'::text,array[9]),true)$q$);
select pg_temp.denied('insert into club_private.reviewers values(auth.uid())');
select pg_temp.denied('select * from club_private.decisions');
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,project_note,consent,status) values('A','A','A','A',true,'approved')$q$);
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,consent) values('A','A','A',true)$q$);
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,links,consent) values('A','A','A',array['javascript:alert(1)'],true)$q$);
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,project_note,consent) values('A','A','A','A',false)$q$);
insert into club_applications(display_name,direction,contribution,project_note,consent) values('A','RL','training','private',true) returning id as a \gset
select pg_temp.denied($q$insert into club_applications(display_name,direction,contribution,project_note,consent) values('A','A','A','A',true)$q$);
select pg_temp.denied($q$update club_applications set status='approved'$q$);
select pg_temp.denied('delete from club_applications');
select pg_temp.denied('insert into club_profiles default values');
select pg_temp.denied(format('select club_review(%L,''approved'',''fake'')',:'a'));
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000002';
select pg_temp.verify(count(*)=0) from club_applications;
insert into club_applications(display_name,direction,contribution,links,consent) values('B','LLM','research',array['https://scholar.google.com/citations?user=example','https://huggingface.co/example'],true) returning id as b \gset
set local role anon;
select pg_temp.verify(count(*)=0) from club_profiles;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000003';
select pg_temp.verify(club_is_reviewer());
select pg_temp.verify(count(*)=2) from club_applications;
insert into club_applications(display_name,direction,contribution,project_note,consent) values('C','AI','RL','test',true) returning id as c \gset
select pg_temp.denied(format('select club_review(%L,''approved'',''self'')',:'c'));
select pg_temp.denied(format('select club_review(%L,''approved'','' '')',:'a'));
select pg_temp.verify(count(*)=3) from club_applications where status='pending';
select pg_temp.denied('select * from club_private.decisions');
select pg_temp.denied('update club_applications set status=''approved''');
select pg_temp.denied('insert into club_profiles default values');
select club_review(:'a','approved','specific contribution');
select club_review(:'b','rejected','unclear role');
select pg_temp.denied(format('select club_review(%L,''approved'',''retry'')',:'b'));
select pg_temp.verify(count(*)=1) from club_applications;
set local role anon;
select pg_temp.verify(count(*)=1 and bool_and(display_name='A' and not (to_jsonb(p) ?| array['project_note','applicant','reviewer','rationale']))) from club_profiles p;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000002';
select pg_temp.verify(count(*)=1 and bool_and(status='rejected')) from club_applications;
insert into club_applications(display_name,direction,contribution,project_note,consent) values('B','AI','training','new',true);
reset role;
select pg_temp.verify(count(*)=2 and bool_and(reviewer='00000000-0000-4000-a000-000000000003')) from club_private.decisions;
delete from club_private.reviewers;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000003';
select pg_temp.verify(not club_is_reviewer());
select pg_temp.verify(count(*)=1 and bool_and(applicant=auth.uid())) from club_applications;
select pg_temp.denied($q$select club_review(gen_random_uuid(),'approved','no')$q$);
reset role;
delete from auth.users where id='00000000-0000-4000-a000-000000000001';
select pg_temp.verify(count(*)=0) from public.club_profiles;
rollback;
