"""PoorBuddy offline lab. Only loopback HTTP and a fresh disposable PG socket."""
import atexit
import json
import os
import shutil
import signal
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
from datetime import datetime

ROOT = Path(__file__).resolve().parent
WEB = ROOT / 'web'
USER, OTHER, REVIEW, SECOND = ['00000000-0000-4000-a000-%012d' % n for n in range(1,5)]
PORT = 18770
TYPES = {'.css':'text/css','.html':'text/html','.js':'text/javascript'}
FILES = ('index.html home.js home.css apply.html review.html people.html work.html love.html '
         'base.css common.js apply.js review.js people.js queue.js validation.js concepts.js').split()
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
       "img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
FIELDS = ('display_name','direction','contribution','links','project_note','consent')
VISIBLE = 'id,display_name,direction,contribution,links'
OWN = VISIBLE+',project_note,status,submitted_at'

class Failure(Exception):
    def __init__(self, code):
        self.code = code

def sql_text(s):
    # Only ASCII hex enters stdin, never user-controlled SQL or psql commands.
    return "convert_from(decode('%s','hex'),'UTF8')" % s.encode('utf-8').hex()

def check_id(value):
    import uuid
    try:
        if str(uuid.UUID(value))==value: return value
    except (ValueError, AttributeError, TypeError): pass
    raise Failure(400)

def validate(d):
    if not isinstance(d,dict) or set(d)!=set(FIELDS) or d['consent'] is not True:
        raise Failure(422)
    for name,limit in [('display_name',40),('direction',120),('contribution',1500),('project_note',3000)]:
        val=d[name]
        if not isinstance(val,str) or len(val)>limit or (name!='project_note' and not val.strip()):
            raise Failure(422)
    links=d['links']
    if not isinstance(links,list) or len(links)>8 or (not links and not d['project_note'].strip()):
        raise Failure(422)
    for link in links:
        if not isinstance(link,str) or len(link)>1024 or not link.startswith('https://') or any(c.isspace() or ord(c)<32 for c in link):
            raise Failure(422)
        u=urlsplit(link)
        if not u.hostname or u.username is not None or ':' in u.netloc or '\\' in link: raise Failure(422)

class Lab:
    def __init__(self):
        self.tools={}
        for name in ('initdb','pg_ctl','psql'):
            path=shutil.which(name)
            if not path: raise RuntimeError('本机缺少 '+name+'，未启动。不会尝试安装或连接其他数据库。')
            self.tools[name]=path
        self.temp=Path(tempfile.mkdtemp(prefix='pb-lab-',dir='/tmp'))
        self.data=self.temp/'data'
        self.lock=threading.Lock()
        self.env={'LC_ALL':'en_US.UTF-8','PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin',
                  'HOME':str(self.temp),'PGPASSFILE':str(self.temp/'never'),'PGCONNECT_TIMEOUT':'3'}
        self.running=False
        atexit.register(self.close)
        try:
            self.exec('initdb','-D',self.data,'-A','trust','-U','postgres','--locale=C','-E','UTF8')
            self.exec('pg_ctl','-D',self.data,'-l',self.temp/'pg.log','-o',
                      "-c listen_addresses='' -c log_statement=none -c log_min_error_statement=panic -k "+str(self.temp)+" -p 55489",'start')
            self.running=True
            self.sql((ROOT/'db/roles.sql').read_text()+(ROOT.parent/'supabase/migrations/202612270001_club.sql').read_text())
            self.sql(f"""insert into auth.users values ('{USER}'),('{OTHER}'),('{REVIEW}'),('{SECOND}');
            insert into auth.identities select id,'github' from auth.users;
            insert into club_private.reviewers values ('{REVIEW}'),('{SECOND}');""")
        except Exception:
            self.close()
            raise

    def exec(self,tool,*args,stdin=None):
        return subprocess.run([self.tools[tool],*args],input=stdin,text=True,cwd=self.temp,
                              env=self.env,capture_output=True,check=True,timeout=35).stdout.strip()

    def sql(self,statement):
        try:
            return self.exec('psql','-X','-w','-qAt','-h',self.temp,'-p','55489','-U','postgres',
                             '-d','postgres','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose',stdin=statement)
        except subprocess.CalledProcessError as exc:
            for marker,code in [('23505',409),('23514',422),('42501',403),('22021',422),('22023',422)]:
                if marker in exc.stderr: raise Failure(code) from None
            raise Failure(500) from None

    def actor(self,uid,stmt):
        assert uid in (None,USER,OTHER,REVIEW,SECOND)
        role='authenticated' if uid else 'anon'
        return self.sql(f"""begin; set local statement_timeout='4s'; set local role {role};
              set local request.jwt.claim.sub='{uid or ''}'; {stmt}; commit;""")

    def get(self,path):
        if path=='/lab/mine':
            data=self.actor(USER,f"""select row_to_json(x) from (select {OWN} from public.club_applications
                 where applicant=auth.uid() order by submitted_at desc limit 1)x""")
            return json.loads(data) if data else None
        if path=='/lab/allowed':
            return self.actor(REVIEW,'select public.club_is_reviewer()')=='t'
        if path=='/lab/profiles':
            return json.loads(self.actor(None,f"""select coalesce(json_agg(x),'[]') from
                (select {VISIBLE} from public.club_profiles order by display_name)x"""))
        if path.startswith('/lab/profile/'):
            target=check_id(path.split('/')[-1])
            v=self.actor(None,f"select row_to_json(x) from (select {VISIBLE} from public.club_profiles where id='{target}')x")
            if not v: raise Failure(404)
            return json.loads(v)
        if path=='/lab/queue' or path.startswith('/lab/queue/'):
            after=''
            if path!='/lab/queue':
                parts=path.split('/')
                if len(parts)!=5: raise Failure(400)
                cursor=check_id(parts[-1])
                stamp=datetime.fromisoformat(unquote(parts[-2]))
                if stamp.tzinfo is None: raise Failure(400)
                # The previous row may no longer be visible to this reviewer.
                after=f"and (submitted_at,id)>({sql_text(stamp.isoformat())}::timestamptz,'{cursor}'::uuid)"
            return json.loads(self.actor(REVIEW,f"""select coalesce(json_agg(x),'[]') from
              (select {VISIBLE},project_note,submitted_at from public.club_applications where
              status='pending' and applicant<>auth.uid() {after} order by submitted_at,id limit 31)x"""))
        raise Failure(404)

    def post(self,path,data):
        if path=='/lab/apply':
            validate(data)
            payload=sql_text(json.dumps(data,ensure_ascii=False))
            self.actor(USER,f"""insert into public.club_applications({','.join(FIELDS)})
             select {','.join(FIELDS)} from jsonb_to_record({payload}::jsonb) as x(display_name text,
               direction text,contribution text,links text[],project_note text,consent boolean)""")
            return {'status':'pending'}
        if path=='/lab/decide':
            if set(data)!=set(('target','outcome','reason')): raise Failure(400)
            target=check_id(data['target'])
            outcome=data['outcome']
            reason=data['reason']
            if outcome not in ('approved','rejected') or not isinstance(reason,str) or not 1<=len(reason.strip())<=500: raise Failure(422)
            self.actor(REVIEW,f"select public.club_review('{target}',{sql_text(outcome)},{sql_text(reason.strip())})")
            return {'status':outcome}
        if path=='/lab/reset' and data=={'scope':'local-examples'}:
            # Only our isolated temporary database, never an external connection.
            with self.lock:
                self.sql('truncate public.club_applications,public.club_profiles,club_private.decisions;')
            return {'reset':True}
        raise Failure(404)

    def close(self):
        if self.running:
            self.exec('pg_ctl','-D',self.data,'-m','fast','stop')
            self.running=False
        if self.temp.exists(): shutil.rmtree(self.temp)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def dispatch(self):
        try:
            host='127.0.0.1:'+str(self.server.server_port)
            if self.headers.get_all('Host')!=[host] or self.headers.get('Sec-Fetch-Site')=='cross-site':
                raise Failure(403)
            url=urlsplit(self.path)
            if url.netloc or url.scheme or url.query or url.fragment: raise Failure(400)
            if self.command=='POST':
                if self.headers.get('Origin')!='http://'+host or self.headers.get('Content-Type')!='application/json' or self.headers.get('X-PoorBuddy')!='offline':
                    raise Failure(403)
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=65536: raise Failure(413)
                data=json.loads(self.rfile.read(size))
                if not isinstance(data,dict): raise Failure(400)
                result=self.server.lab.post(url.path,data)
            elif url.path.startswith('/lab/'):
                if self.headers.get('X-PoorBuddy')!='offline': raise Failure(403)
                result=self.server.lab.get(url.path)
            else:
                name=url.path[1:] or 'index.html'
                if name not in FILES or (WEB/name).is_symlink(): raise Failure(404)
                return self.respond(200,(WEB/name).read_bytes(),TYPES[(WEB/name).suffix])
            self.respond(200,json.dumps(result,ensure_ascii=False).encode())
        except Failure as exc: self.respond(exc.code,b'{}')
        except (ValueError,TypeError,UnicodeError): self.respond(400,b'{}')
        except (BrokenPipeError,ConnectionResetError): pass
        except Exception: self.respond(500,b'{}')
    def respond(self,status,data,mime='application/json'):
        self.send_response(status)
        for k,v in {'Content-Type':mime+'; charset=utf-8','Content-Length':str(len(data)),
            'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
            'X-Frame-Options':'DENY','Content-Security-Policy':CSP,'Cross-Origin-Resource-Policy':'same-origin',
            'X-Robots-Tag':'noindex,nofollow','Permissions-Policy':'geolocation=(), microphone=(), camera=()'}.items():
            self.send_header(k,v)
        self.end_headers()
        if self.command!='HEAD':self.wfile.write(data)
    do_GET=do_HEAD=do_POST=dispatch

if __name__=='__main__':
    def exit_server(*_): raise KeyboardInterrupt
    signal.signal(signal.SIGTERM,exit_server)
    with ThreadingHTTPServer(('127.0.0.1',PORT),Handler) as server:
        server.lab=Lab()
        try:
            print(f'仅供虚构数据演示 http://127.0.0.1:{PORT}/',flush=True)
            server.serve_forever()
        except KeyboardInterrupt: pass
        finally: server.lab.close()
