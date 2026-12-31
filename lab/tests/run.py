"""Offline Chrome regression against a new disposable database on an ephemeral port.
Run from the lab directory using python3 -I -B tests/run.py.
"""
from pathlib import Path
import importlib.util,threading,tempfile,subprocess,shutil,os,time
root=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('offline',root/'start.py')
app=importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
# Construct candidate copies without reading a settings file or changing the base.
import re
from urllib.parse import urlsplit
def prepare(tmp):
    paths={}
    for area,names in [('app',['apply.js','apply.html','apply.css']),('admin',['index.html','queue.js','review.js','review.css'])]:
        dest=root.parent/('site' if area=='app' else 'reviewer')
        for name in names:
            text=(dest/'public'/name).read_text()
            if name.endswith('.html'):
                text=text.replace("connect-src https://project.invalid","connect-src 'self'")
            if name in ['apply.js','review.js']:
                text=(root/'tests/offline.js').read_text()+'\n'+text.split('\n',1)[1]
                if area=='app':
                    text=text[:text.index('const configured =')]+'const configured=true\n'+text[text.index('const providers ='):]
                else:
                    text=text[:text.index('const ready=')]+'const callback=here, ready=true\n'+text[text.index('const storage='):]
                assert 'settings.js' not in text
                text=re.sub(r'location.assign\(.*','throw Error("No external navigation")',text)
            paths['/'+('review.html' if name=='index.html' else name)]=text.encode()
    return paths
class Candidate(app.Handler):
    def dispatch(self):
        path=urlsplit(self.path).path
        if path.startswith('/lab/'):return super().dispatch()
        if self.command!='GET' or self.headers.get_all('Host')!=['127.0.0.1:'+str(self.server.server_port)] or path not in self.server.paths:
            return self.respond(404,b'{}')
        self.respond(200,self.server.paths[path],app.TYPES[Path(path).suffix])

    do_GET=do_HEAD=do_POST=dispatch
chrome=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
node=shutil.which('node')
if not (chrome.is_file() and node):
    raise SystemExit('Requires existing Chrome for macOS and Node with WebSocket support.')
with tempfile.TemporaryDirectory(dir='/tmp',prefix='pb-check-') as d,app.ThreadingHTTPServer(('127.0.0.1',0),Candidate) as server:
    tmp=Path(d)
    (tmp/'local-port').write_text(str(server.server_port))
    (tmp/'screens').mkdir()
    server.paths=prepare(tmp)
    lab=app.Lab()
    server.lab=lab
    threading.Thread(target=server.serve_forever,daemon=True).start()
    child=None
    try:
        # Match the live role count in our newly initialized disposable cluster.
        lab.sql(f"delete from club_private.reviewers where user_id='{app.SECOND}';")
        assert lab.sql('select count(*) from club_private.reviewers;').strip()=='1'
        own=lab.actor(app.REVIEW,"""insert into public.club_applications(display_name,direction,contribution,links,project_note,consent)
            values('Offline reviewer','AI','Benchmark','{}','Local simulation only',true) returning id""").strip()
        assert not lab.get('/lab/queue')
        try:
            lab.actor(app.REVIEW,f"select public.club_review('{own}','approved','self review test')")
            raise AssertionError('Self decision accepted')
        except app.Failure as e:
            assert e.code==403
        assert not lab.get('/lab/profiles')
        assert lab.actor(app.REVIEW,f"select status from public.club_applications where id='{own}'").strip()=='pending'
        lab.post('/lab/reset',{'scope':'local-examples'})
        print('PASS single reviewer self-decision refused, queue empty, application remains pending',flush=True)
        child=subprocess.Popen([chrome,'--headless','--disable-background-networking','--disable-gpu','--no-first-run',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+str(tmp/'browser'),
          '--remote-debugging-port=0','about:blank'],cwd=tmp,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for n in range(100):
            if (tmp/'browser/DevToolsActivePort').is_file(): break
            time.sleep(.1)
        else: raise RuntimeError('Isolated browser failed to start')
        for script in ['check.mjs']:
            subprocess.run([node,root/'tests'/script],cwd=tmp,env={'HOME':d,'PATH':'/usr/bin:/bin'},check=True,timeout=120)
        print('Browser suite passed. Closing the temporary lab.')
    finally:
        if child is not None:
            child.terminate()
            try: child.wait(timeout=6)
            except subprocess.TimeoutExpired: child.kill();child.wait()
        server.shutdown()
        lab.close()
