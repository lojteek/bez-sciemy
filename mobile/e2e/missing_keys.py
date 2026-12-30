"""Lista kluczy i18n używanych w kodzie, a brakujących w słowniku PL (z rozwinięciem kluczy dynamicznych)."""
import glob, re, sys
pl = open('src/i18n/dict/pl.ts').read()
have = set(re.findall(r"^  '([^']+)':", pl, re.M))
used = set()
for f in glob.glob('src/**/*.ts*', recursive=True):
    s = open(f).read()
    used |= set(re.findall(r"""\bt\(\s*'([a-z0-9_]+\.[a-z0-9_.]+)'""", s))
    used |= set(re.findall(r"""'([a-z0-9_]+\.[a-z0-9_.]+)' as Key""", s))
    used |= set(re.findall(r"""\bk: '([a-z0-9_]+\.[a-z0-9_.]+)'""", s))
    for pre, body in re.findall(r"""`([a-z0-9_.]+\.)\$\{[^}]+\}([a-z0-9_.]*)`""", s):
        pass
dyn = dict(a.split('=') for a in sys.argv[1:])
for pre, vals in dyn.items():
    used |= {pre + v for v in vals.split(',')}
print("\n".join(sorted(k for k in used - have if not k.startswith('bz.'))))
