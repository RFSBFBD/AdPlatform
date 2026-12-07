#!/usr/bin/env python3
"""Compare two OR parity dumps. Prints one line per scenario and exits 1 on any difference."""
import json, re, sys

VOLATILE = re.compile(r'(run_id|snapshot_id|generated_at|created_at|updated_at|archived_at|token|request_id|evaluated_at)$')

def load(path):
    out = {}
    for block in open(path).read().split('=== ')[1:]:
        name, _, body = block.partition('\n')
        line = body.strip().splitlines()[0] if body.strip() else ''
        try:
            out[name.strip()] = json.loads(line)
        except Exception:
            out[name.strip()] = {'_raw': line[:400]}
    return out

def clean(o):
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items() if not VOLATILE.search(k)}
    if isinstance(o, list):
        return [clean(v) for v in o]
    return o

a, b = load(sys.argv[1]), load(sys.argv[2])
bad = 0
for name in a:
    left = json.dumps(clean(a[name]), sort_keys=True)
    right = json.dumps(clean(b.get(name, {})), sort_keys=True)
    same = left == right
    bad += 0 if same else 1
    status = (a[name].get('data') or a[name]).get('status')
    print(f"{'MATCH' if same else 'DIFF '}  {name}  status={status}")
print('all identical' if bad == 0 else f'{bad} scenario(s) differ')
sys.exit(0 if bad == 0 else 1)
