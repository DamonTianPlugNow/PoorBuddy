"""Offline preflight. Scan only reviewed paths. Never print matched content."""
from pathlib import Path
import re
root=Path(__file__).resolve().parent
files=(root/'FILES.txt').read_text().splitlines()
def require(ok,name):
    if not ok: raise SystemExit('Check failed: '+str(name))
actual=set()
for p in root.rglob('*'):
    name=p.relative_to(root)
    if name.parts[0]=='.git':continue
    require(not p.is_symlink(), name)
    if p.is_file():actual.add(name.as_posix())
require(actual==set(files),'unlisted or missing files')
patterns=[
 r'(?i)sb_(?:publishable|secret)_[\w-]{10,}|gh[pousr]_[\w-]{20,}|github_pat_[\w-]{20,}|AKIA[A-Z0-9]{16}',
 r'eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.|-----BEGIN [A-Z ]*PRIVATE KEY',
 r'(?i)https://[a-z0-9]{20}\.supabase\.co|postgres(?:ql)?://|/[U]sers/|/[h]ome/[^/]+/',
 r'(?i)(?:client_secret|service_role|password|refresh_token|access_token)\s*[:=]\s*["\x27][\w-]{10,}',
 r'(?i)[a-z0-9._+-]+@(?!example\.invalid)[\w.-]+\.[a-z]{2,}',
 r'(?i)\b(?!00000000-)[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b'
]
for name in files:
    s=(root/name).read_text(encoding='utf8')
    require('\0' not in s and not any(re.search(p,s) for p in patterns),name)
    if name.endswith('settings.js'):
        require(s.startswith("export const projectURL = ''\nexport const publishableKey = ''\n"),name)
    if name.startswith('operator/') and name.endswith('.sql'):
        require('NULL' in s,name)
    if name.endswith('.py'):compile(s,name,'exec')
for name in ['reviewer/start.py','reviewer/public/review.js','reviewer/public/index.html','site/vercel.json','site/public/apply.html']:
    require('https://project.invalid' in (root/name).read_text(),name)
require('https://site.invalid/apply.html' in (root/'site/public/apply.js').read_text(),'callback')
print('Source preflight passed:',len(files),'files. Heuristics do not replace manual review.')
