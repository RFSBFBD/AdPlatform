# OR parity check

Proves that a change does not move any Operations Research output: same fixture, same
requests, run on `main` and on the branch, then compared field by field.

## Run

```bash
# 1. local disposable database (never staging or production)
#    DB_DATABASE must end in _e2e
php ops/or-parity/seed_parity.php

# 2. one file per branch
./ops/or-parity/run_branch.sh main              /tmp/or_parity/main.txt
./ops/or-parity/run_branch.sh <your-branch>     /tmp/or_parity/branch.txt

# 3. compare (drops only run_id/snapshot_id/timestamps, keeps every number as sent)
python3 ops/or-parity/compare.py /tmp/or_parity/main.txt /tmp/or_parity/branch.txt
```

## Fixed scenarios

| id | request |
|----|---------|
| S1 | GET /analytics/operations-research?budget=10000&curve_mode=assumed&objective=MAXIMIZE_REPORTED_VALUE&outcome_basis=platform_reported_credit&budget_horizon=per_30_days&saturation_multiplier=3 |
| S2 | same, budget=25000, curve_mode=fitted |
| S3 | same, budget=5000, budget_mode=at_most, min_marginal_roas=2 |
| S4 | POST /analytics/optimization-pacing (days 30, meta 6000/250, google 4000/180) |
| S5 | POST /analytics/optimization-backtest (evaluation_days 7) |

## Fixture

`seed_parity.php` creates `parity@e2e.invalid` with three accounts (two Meta, one Google),
45 days of metrics each, no legacy `recorded_reporting_responses` rows, one currency and
one timezone. Dates are relative to the day the seed runs, so re-seed and re-run both
sides on the same day.

## Known limit of the local fixture

The optimizer needs two channels, while the outcome guard refuses to pool two providers.
So S1-S3 answer with an abstain status locally, and their parity is proven on the whole
payload rather than on a computed split. S5 does compute: fit, holdout residuals, modeled
vs actual revenue and the optimal spend are all compared at full float precision.
