#!/bin/bash
set -u
BR="$1"; OUT="$2"
cd /tmp/AdPlatform || exit 1
git checkout -q "$BR" || { echo "checkout failed: $BR"; exit 1; }
pkill -f "php -S 127.0.0.1:8001" 2>/dev/null; sleep 1
cd /tmp/AdPlatform/backend || exit 1
DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_PORT=5432 DB_DATABASE=qarrarat_e2e DB_USERNAME=postgres DB_PASSWORD=postgres \
  setsid nohup /tmp/phpbin/php -S 127.0.0.1:8001 -t public > /tmp/or_parity/php-$(echo "$BR" | tr "/" "_").log 2>&1 &
sleep 3
API=http://127.0.0.1:8001/api/v1
TOKEN=$(curl -s -m 30 -X POST "$API/auth/login" -H 'Content-Type: application/json' -H 'Accept: application/json' \
  -d '{"email":"parity@e2e.invalid","password":"password"}' | jq -r '[.. | .token? // empty] | first // empty')
if [ -z "$TOKEN" ]; then echo "LOGIN FAILED on $BR"; exit 1; fi
H=(-H "Authorization: Bearer $TOKEN" -H 'Accept: application/json' -H 'Content-Type: application/json')
{
  echo "=== S1 assumed 10000 max_value"
  curl -s -m 60 "${H[@]}" "$API/analytics/operations-research?budget=10000&curve_mode=assumed&objective=MAXIMIZE_REPORTED_VALUE&outcome_basis=platform_reported_credit&budget_horizon=per_30_days&saturation_multiplier=3"
  echo; echo "=== S2 fitted 25000 max_conversions"
  curl -s -m 90 "${H[@]}" "$API/analytics/operations-research?budget=25000&curve_mode=fitted&objective=MAXIMIZE_REPORTED_VALUE&outcome_basis=platform_reported_credit&budget_horizon=per_30_days&saturation_multiplier=3"
  echo; echo "=== S3 assumed 5000 at_most roas2"
  curl -s -m 60 "${H[@]}" "$API/analytics/operations-research?budget=5000&curve_mode=assumed&objective=MAXIMIZE_REPORTED_VALUE&outcome_basis=platform_reported_credit&budget_mode=at_most&min_marginal_roas=2&budget_horizon=per_30_days&saturation_multiplier=3"
  echo; echo "=== S4 pacing"
  curl -s -m 60 "${H[@]}" -X POST "$API/analytics/optimization-pacing" -d '{"days":30,"channels":[{"channel":"meta","budget":6000,"daily_cap":250},{"channel":"google","budget":4000,"daily_cap":180}]}'
  echo; echo "=== S5 backtest"
  curl -s -m 90 "${H[@]}" -X POST "$API/analytics/optimization-backtest" -d '{"evaluation_days":7}'
  echo
} > "$OUT"
echo "wrote $OUT ($(wc -c < "$OUT") bytes)"
