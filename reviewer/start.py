"""Only serve an explicit in-memory snapshot of the local review interface."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HOST='127.0.0.1'
PORT=18769
ORIGIN=f'http://{HOST}:{PORT}'
WEB=Path(__file__).resolve().parent/'public'
FILES={'index.html':'text/html','review.css':'text/css','review.js':'text/javascript',
       'queue.js':'text/javascript','settings.js':'text/javascript'}
if WEB.is_symlink() or any((WEB/name).is_symlink() for name in FILES):
    raise SystemExit('Symlinks are not allowed.')
STATIC={('/' if n=='index.html' else '/'+n):(t,(WEB/n).read_bytes()) for n,t in FILES.items()}
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        try:
            route=urlsplit(self.path)
        except ValueError:
            self.send_error(400)
            return
        if (self.headers.get_all('Host')!=[f'{HOST}:{PORT}'] or route.scheme or route.netloc
            or route.path not in STATIC or self.headers.get('Origin',ORIGIN)!=ORIGIN
            or (route.path!='/' and self.headers.get('Sec-Fetch-Site')=='cross-site')):
            self.send_error(404)
            return
        mime,data=STATIC[route.path]
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Content-Security-Policy',"default-src 'none'; style-src 'self'; script-src 'self'; connect-src https://project.invalid; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        self.send_header('Cache-Control','private, no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=()')
        self.end_headers()
        if self.command!='HEAD': self.wfile.write(data)
    do_HEAD=do_GET

if __name__=='__main__':
    with ThreadingHTTPServer((HOST,PORT), Handler) as server:
        print(ORIGIN+'/',flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
