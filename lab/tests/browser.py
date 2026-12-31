"""Offline Chrome regression against a new disposable database on an ephemeral port.
Run from the lab directory using python3 -I -B tests/browser.py.
"""
from pathlib import Path
import importlib.util,threading,tempfile,subprocess,shutil,os,time
root=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('offline',root/'start.py')
app=importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
chrome=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
node=shutil.which('node')
if not (chrome.is_file() and node):
    raise SystemExit('Requires existing Chrome for macOS and Node with WebSocket support.')
with tempfile.TemporaryDirectory(dir='/tmp',prefix='pb-check-') as d,app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler) as server:
    tmp=Path(d)
    (tmp/'local-port').write_text(str(server.server_port))
    (tmp/'screens').mkdir()
    lab=app.Lab()
    server.lab=lab
    threading.Thread(target=server.serve_forever,daemon=True).start()
    child=None
    try:
        child=subprocess.Popen([chrome,'--headless','--disable-background-networking','--disable-gpu','--no-first-run',
          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+str(tmp/'browser'),
          '--remote-debugging-port=0','about:blank'],cwd=tmp,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for n in range(100):
            if (tmp/'browser/DevToolsActivePort').is_file(): break
            time.sleep(.1)
        else: raise RuntimeError('Isolated browser failed to start')
        for script in ['concepts.mjs','e2e.mjs','errors.mjs']:
            subprocess.run([node,root/'tests'/script],cwd=tmp,env={'HOME':d,'PATH':'/usr/bin:/bin'},check=True,timeout=120)
        print('Browser suite passed. Closing the temporary lab.')
    finally:
        if child is not None:
            child.terminate()
            try: child.wait(timeout=6)
            except subprocess.TimeoutExpired: child.kill();child.wait()
        server.shutdown()
        lab.close()
