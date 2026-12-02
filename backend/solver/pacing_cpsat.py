#!/usr/bin/env python3
"""Certified CP-SAT even-pacing planner, stdin/stdout JSON, no network or files."""
import json, sys, math
VERSION = 'pacing-cpsat-1'
def run(payload):
    from ortools.sat.python import cp_model
    import ortools
    channels=payload['channels']; days=payload['days']
    if not isinstance(days,int) or not 1<=days<=90 or not 1<=len(channels)<=100:
        raise ValueError('Invalid pacing scope')
    total_days=len(channels)*days
    if total_days>9000:raise ValueError('Pacing size limit exceeded')
    keys=[];budgets=[];caps=[]
    for ch in channels:
        b=ch['budget'];c=ch['daily_cap'];k=ch['channel']
        if not isinstance(k,str) or not 1<=len(k)<=200 or k in keys:raise ValueError('Invalid channel key')
        if not all(isinstance(x,(int,float)) and math.isfinite(x) and x>=0 for x in [b,c]):raise ValueError('Invalid amounts')
        if c<=0 and b>0:raise ValueError('Positive budget requires a positive daily cap')
        if b>c*days+1e-9:raise ValueError('Budget exceeds daily cap times days')
        keys.append(k);budgets.append(int(round(b*100)));caps.append(int(round(c*100)))
    m=cp_model.CpModel();x={};e={}
    for i,k in enumerate(keys):
        tgt=budgets[i]//days
        for d in range(days):
            v=m.NewIntVar(0,caps[i],f'x_{i}_{d}');x[(i,d)]=v
            dev=m.NewIntVar(0,caps[i],f'e_{i}_{d}');e[(i,d)]=dev
            m.Add(dev>=v-tgt);m.Add(dev>=tgt-v)
        m.Add(sum(x[(i,d)] for d in range(days))==budgets[i])
    m.Minimize(sum(e.values()))
    s=cp_model.CpSolver();s.parameters.max_time_in_seconds=10.0;s.parameters.num_search_workers=1;s.parameters.random_seed=1
    st=s.Solve(m)
    base={'solver':'ortools cp-sat','ortools_version':ortools.__version__,'model_version':VERSION,'solver_status':int(st)}
    if st!=cp_model.OPTIMAL:return base|{'status':'not_solved','reason':'CP-SAT did not prove optimality within the limit. No plan accepted.'}
    plan={k:[s.Value(x[(i,d)])/100.0 for d in range(days)] for i,k in enumerate(keys)}
    totals={k:sum(plan[k]) for k in keys}
    return base|{'status':'ok','days':days,'plan':plan,'totals':totals,'objective_deviation':float(s.ObjectiveValue())/100.0,'bound_deviation':float(s.BestObjectiveBound())/100.0,'wall_time':float(s.WallTime())}
if __name__=='__main__':
    try:
        raw=sys.stdin.buffer.read(4000001)
        if len(raw)>4000000:raise ValueError('Input too large')
        print(json.dumps(run(json.loads(raw)),allow_nan=False,separators=(',',':')))
    except ImportError:
        print(json.dumps({'status':'unavailable','reason':'OR-Tools CP-SAT runtime dependency is not installed.'}))
    except Exception:
        print(json.dumps({'status':'invalid_or_failed','reason':'Invalid input or solver execution failed. No plan.'}))
