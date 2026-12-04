# Phase 3 plan: automatic Arabic reports and budget alerts

Findings from the code (main f2337b2)
- No mail transport is configured (MAIL_MAILER=log) and there is no WhatsApp integration, so nothing can be delivered to a phone or inbox yet.
- The Laravel scheduler exists (routes/console.php: sync-all, site-events:prune) but the Vercel container backend has no cron runner confirmed. A scheduled job needs a free external trigger (GitHub Actions cron calling a protected endpoint, or Vercel Cron).
- Budget data: business_profiles.budget_cap and budget_cap_horizon; spend lives in performance_metrics per connected account and client.

Scope
1. Arabic report: one report per client (and per agency) with spend, clicks, conversions per platform, same gap rules as the portal ("not available" is never zero), RTL layout, printable.
2. Budget alerts: rules per client (monthly cap, warn at 80 percent and 100 percent, spend jump versus last 7 days). Alerts are stored, shown in-app, and listed in the Arabic report.
3. Delivery (needs Mohamed's choice, free only): in-app plus shareable report link now; email through a free SMTP sender; WhatsApp is not free through the official API, so it is a wa.me share link until he approves a paid or approved route.
4. Scheduling: weekly or monthly, owner-configurable, triggered by a free external cron hitting a token-protected endpoint.

Data (migration ask before applying): report_schedules, alert_rules, alerts.
