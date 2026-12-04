# Phase 2 plan: client portal, two-step approvals, client connect link

Starting point (already in main): read-only portal link per client (ClientPortalLink, /portal/{token}).

Scope
1. Portal: show approvals waiting for the client, with approve / request changes buttons (token link, no login).
2. Two-step approvals: agency member proposes (draft) -> agency owner/manager approves internally -> client approves -> status approved. Each step recorded with who/when. Rejection returns it to draft with a note.
3. Client connect link: agency creates a one-time Arabic link per client; client opens it, sees plain steps, and (once phase 5 OAuth exists) connects accounts. In this phase the link, page, pre-checks text and expiry handling are built; the actual Facebook/Instagram connect button arrives in phase 5.

Data (needs migration ask before applying): approval_requests, approval_events, client_connect_links.
Open items to fix here: hide report-link buttons from Viewer on Clients.
