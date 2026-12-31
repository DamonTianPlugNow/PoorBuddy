"""Offline regression. Creates fresh private clusters; takes no database URL."""
from pathlib import Path
from urllib.parse import quote
import importlib.util,threading,unittest,http.client,json
from concurrent.futures import ThreadPoolExecutor
root=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('local_lab',root/'start.py')
app=importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
note='内部测试说明，仅审核视角'
sample=dict(display_name='纸飞机',direction='模型训练',contribution='推理对照实验',links=[],project_note=note,consent=True)
def against(server,path,data=None,*,foreign=False):
    port=server.server_port
    client=http.client.HTTPConnection('127.0.0.1',port,timeout=3)
    headers={'Content-Type':'application/json','X-PoorBuddy':'offline','Origin':'http://127.0.0.1:'+str(port)}
    if foreign: headers['Origin']='https://example.invalid'
    client.request('GET' if data is None else 'POST',path,None if data is None else json.dumps(data),headers)
    result=client.getresponse()
    body=result.read()
    client.close()
    return result.status,body

class Regression(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=app.Lab()
        cls.addClassCleanup(cls.lab.close)
    def setUp(self):
        self.lab.post('/lab/reset',{'scope':'local-examples'})
    def test_default_privileges_and_original_suite(self):
        # Restore fixture state on success, including original UUIDs.
        checks=self.lab.sql((root.parent/'supabase/checks/verify.sql').read_text()).splitlines()
        self.assertEqual(len(checks),9)
        self.assertTrue(all(r.endswith('|t') for r in checks))
        suite=(root/'tests/permissions.sql').read_text().replace('begin;', 'begin; delete from auth.users;',1)
        self.lab.sql(suite)
        self.assertEqual(self.lab.sql('select count(*) from auth.users;'),'4')
    def test_single_decision_under_contention(self):
        self.lab.post('/lab/apply',sample)
        target=self.lab.get('/lab/mine')['id']
        barrier=threading.Barrier(2)
        def decide(uid,outcome):
            barrier.wait(4)
            try:
                self.lab.actor(uid,f"select public.club_review('{target}','{outcome}','test')")
                return outcome
            except app.Failure as e:
                self.assertEqual(e.code,403)
                return 'refused'
        with ThreadPoolExecutor(max_workers=2) as pool:
            f=pool.submit(decide,app.REVIEW,'approved')
            g=pool.submit(decide,app.SECOND,'rejected')
            outcomes=[f.result(),g.result()]
        self.assertEqual(outcomes.count('refused'),1)
        winner=self.lab.get('/lab/mine')['status']
        self.assertIn(winner,outcomes)
        self.assertEqual(self.lab.sql('select decision from club_private.decisions'),winner)
        self.assertEqual(len(self.lab.get('/lab/profiles')),int(winner=='approved'))
    def test_single_insert_under_contention(self):
        def insert(_):
            try: self.lab.post('/lab/apply',sample);return 'ok'
            except app.Failure as e:return e.code
        with ThreadPoolExecutor(max_workers=4) as pool:
            outcomes=list(pool.map(insert,range(4)))
        self.assertEqual(outcomes.count('ok'),1)
        self.assertEqual(outcomes.count(409),3)
    def test_decision_rollback(self):
        self.lab.post('/lab/apply',sample)
        target=self.lab.get('/lab/mine')['id']
        for reason in (' ', 'a'*501):
            with self.assertRaises(app.Failure):
                self.lab.actor(app.REVIEW,f"select public.club_review('{target}','approved','{reason}')")
            self.assertEqual(self.lab.get('/lab/mine')['status'],'pending')
            self.assertEqual(self.lab.get('/lab/profiles'),[])
        self.assertEqual(self.lab.sql('select count(*) from club_private.decisions'),'0')
    def test_public_projection_and_reapply(self):
        self.lab.post('/lab/apply',sample)
        rejected=self.lab.get('/lab/mine')['id']
        self.assertEqual(self.lab.actor(app.OTHER,'select count(*) from club_applications'),'0')
        with self.assertRaises(app.Failure):self.lab.get('/lab/profile/'+rejected)
        self.lab.post('/lab/decide',dict(target=rejected,outcome='rejected',reason='not enough detail'))
        with self.assertRaises(app.Failure):self.lab.get('/lab/profile/'+rejected)
        self.lab.post('/lab/apply',dict(sample,links=['https://scholar.google.com/citations?user=example']))
        approved=self.lab.get('/lab/mine')['id']
        self.assertNotEqual(approved,rejected)
        self.lab.post('/lab/decide',dict(target=approved,outcome='approved',reason='ok'))
        row=self.lab.get('/lab/profile/'+approved)
        self.assertEqual(set(row),{'id','display_name','direction','contribution','links'})
        self.assertNotIn(note,str(row))
        self.assertEqual(self.lab.get('/lab/profiles'),[row])
        with self.assertRaises(app.Failure):self.lab.get('/lab/profile/'+rejected)
    def test_missing_material_and_invalid_fields(self):
        for change in [dict(consent=False),dict(applicant=app.OTHER),dict(status='approved'),
                       dict(contribution='   '),dict(links=['https://example.invalid']*9),
                       dict(links=['http://example.invalid']),dict(links=['javascript:alert(1)']),
                       dict(direction='x'*121),dict(display_name='x'*41),
                       dict(links=['https://a:b@example.invalid']),dict(links=[None]),dict(project_note='  ')]:
            with self.subTest(change=change),self.assertRaises(app.Failure):
                self.lab.post('/lab/apply',dict(sample,**change))
        self.assertIsNone(self.lab.get('/lab/mine'))
    def test_untrusted_text_is_data(self):
        content="';\n\\echo inert\n<img src=x onerror=alert(1)>"
        self.lab.post('/lab/apply',dict(sample,contribution=content))
        self.assertEqual(self.lab.get('/lab/mine')['contribution'],content)
    def test_cursor_and_ties(self):
        self.addCleanup(self.lab.sql,"delete from auth.users where id in(select md5(n::text)::uuid from generate_series(1,32)n)")
        self.lab.sql("""insert into auth.users select md5(n::text)::uuid from generate_series(1,32)n;
        insert into club_applications(applicant,display_name,direction,contribution,project_note,consent)
        select md5(n::text)::uuid,'fixture','RL','work','private',true from generate_series(1,32)n;""")
        rows=self.lab.get('/lab/queue')
        self.assertEqual(len(rows),31)
        self.assertEqual(len(set(r['submitted_at'] for r in rows)),1)
        self.lab.post('/lab/decide',dict(target=rows[0]['id'],outcome='rejected',reason='test'))
        cursor=rows[29]['id']
        self.lab.post('/lab/decide',dict(target=cursor,outcome='rejected',reason='test'))
        rest=self.lab.get('/lab/queue/'+quote(rows[29]['submitted_at'])+'/'+cursor)
        self.assertEqual(len(rest),2)
        self.assertEqual(rest[0]['id'],rows[30]['id'])
    def test_loopback_file_isolation(self):
        with app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler) as s:
            s.lab=self.lab
            thread=threading.Thread(target=s.serve_forever,daemon=True);thread.start()
            try:
                self.assertEqual(against(s,'/lab/apply',sample,foreign=True)[0],403)
                self.assertEqual(against(s,'/lab/apply',dict(sample,status='approved'))[0],422)
                for path in ['/config.js','/settings.js','/start.py','/db/schema.sql','/../start.py','/.git/config','/tests/database.py']:
                    self.assertEqual(against(s,path)[0],404)
                self.assertIsNone(self.lab.get('/lab/mine'))
            finally:s.shutdown();thread.join()
if __name__=='__main__': unittest.main(verbosity=2)
