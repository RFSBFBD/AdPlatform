/**
 * Shared styles for the owner console. Every admin page includes this string so the
 * cards, buttons, pills and tables look the same on all of them, and the brand
 * tokens (burgundy #4a0e27, gold #e9b44c, cream #f6e9dc) stay in one place.
 */
export const ADMIN_UI = `
  :host { display: block; color: #2a1620; }
  .card { background: #fffdfb; border: 1px solid #efe3d8; border-radius: 16px; padding: 18px 20px; box-shadow: 0 1px 2px rgba(74, 14, 39, 0.04); }
  .card-h { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
  .card-h h3 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; }
  .card-h .side { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .muted { color: #7a6670; }
  .small { font-size: 12px; }
  .hint { font-size: 12px; color: #7a6670; margin: 0; line-height: 1.7; }
  .stack { display: grid; gap: 16px; }
  .grid2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
  .grid3 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }

  .btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border: 1px solid #e6d8cb; background: #fffdfb; color: #3a0b1f; border-radius: 10px; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; transition: background .15s ease, border-color .15s ease, transform .15s ease; }
  .btn:hover:not(:disabled) { background: #fdf6ef; border-color: #d9c4b1; }
  .btn:active:not(:disabled) { transform: translateY(1px); }
  .btn:disabled { opacity: .5; cursor: not-allowed; }
  .btn.primary { background: #4a0e27; border-color: #4a0e27; color: #fff; }
  .btn.primary:hover:not(:disabled) { background: #5d1633; border-color: #5d1633; }
  .btn.gold { background: #e9b44c; border-color: #e9b44c; color: #3a0b1f; font-weight: 600; }
  .btn.gold:hover:not(:disabled) { background: #f0c469; border-color: #f0c469; }
  .btn.ghost { background: transparent; border-color: transparent; }
  .btn.ghost:hover:not(:disabled) { background: #f6e9dc; }
  .btn.danger { color: #b42318; border-color: #f0cfcb; }
  .btn.danger:hover:not(:disabled) { background: #fdeceb; }
  .btn.sm { padding: 5px 10px; font-size: 12px; border-radius: 8px; }
  .btn.wide { width: 100%; justify-content: center; }

  input, select, textarea { padding: 9px 12px; border: 1px solid #e6d8cb; border-radius: 10px; font: inherit; font-size: 13px; background: #fff; color: #2a1620; min-width: 0; }
  input:not([type='checkbox']):not([type='radio']), select, textarea { width: 100%; box-sizing: border-box; }
  input:focus, select:focus, textarea:focus { outline: 2px solid rgba(233, 180, 76, .45); outline-offset: 1px; border-color: #e9b44c; }
  input[type='checkbox'] { width: 16px; height: 16px; accent-color: #4a0e27; padding: 0; }
  select { cursor: pointer; }
  .field { display: grid; gap: 6px; font-size: 12px; color: #7a6670; min-width: 0; }
  .field > span { font-weight: 500; }
  .form-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); align-items: end; }
  .toolbar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .toolbar input, .toolbar select { width: auto; }
  .toolbar input[type='search'] { flex: 1 1 240px; }

  .pill { display: inline-flex; align-items: center; gap: 5px; font-style: normal; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 500; white-space: nowrap; }
  .pill::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: .8; }
  .pill.ok { background: #e7f6ec; color: #0b6b3a; }
  .pill.off { background: #fdeceb; color: #b42318; }
  .pill.warn { background: #fdf1dc; color: #96601a; }
  .pill.info { background: #eef1fb; color: #36416f; }
  .pill.none { background: #f3ece6; color: #7a6670; }
  .pill.gold { background: #fbf0d9; color: #7a5310; }

  .kpi-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
  .kpi { position: relative; background: #fffdfb; border: 1px solid #efe3d8; border-radius: 16px; padding: 16px 18px 15px; display: grid; gap: 4px; overflow: hidden; }
  .kpi::before { content: ''; position: absolute; inset-inline-start: 0; top: 0; bottom: 0; width: 3px; background: #e9b44c; }
  .kpi.alert::before { background: #b42318; }
  .kpi.good::before { background: #0b6b3a; }
  .kpi .v { font-size: 27px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; font-variant-numeric: tabular-nums; }
  .kpi .l { font-size: 13px; color: #4a3a42; }
  .kpi .h { font-size: 11px; color: #9a8890; }

  .bars { display: grid; gap: 11px; }
  .bar-row { display: grid; grid-template-columns: minmax(110px, 1.1fr) minmax(90px, 2fr) auto; gap: 12px; align-items: center; font-size: 13px; }
  .bar-row .bl { color: #4a3a42; overflow: hidden; text-overflow: ellipsis; }
  .bar-row .bv { color: #7a6670; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .track { background: #f4eae0; border-radius: 999px; height: 10px; overflow: hidden; }
  .fill { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #4a0e27, #8a2b52); transition: width .55s cubic-bezier(.2,.7,.2,1); }
  .fill.gold { background: linear-gradient(90deg, #e9b44c, #d59a2c); }

  table.t { width: 100%; border-collapse: collapse; font-size: 13px; }
  table.t th { text-align: start; color: #7a6670; font-weight: 500; font-size: 12px; padding: 8px 10px; border-bottom: 1px solid #efe3d8; white-space: nowrap; }
  table.t td { padding: 10px; border-bottom: 1px solid #f7ede4; vertical-align: middle; }
  table.t tbody tr:hover { background: #fdf8f2; }
  table.t tr:last-child td { border-bottom: 0; }
  .num { font-variant-numeric: tabular-nums; }

  .empty { padding: 26px 12px; text-align: center; color: #9a8890; font-size: 13px; }
  .err { background: #fdeceb; color: #b42318; border: 1px solid #f6d5d2; padding: 10px 14px; border-radius: 12px; font-size: 13px; }
  .msg { font-size: 12px; margin: 6px 0 0; }
  .msg.ok { color: #0b6b3a; }
  .msg.bad { color: #b42318; }
  .loading { display: flex; align-items: center; gap: 8px; padding: 14px 4px; color: #7a6670; font-size: 13px; }
  .loading::before { content: ''; width: 12px; height: 12px; border-radius: 50%; border: 2px solid #e6d8cb; border-top-color: #4a0e27; animation: admspin .7s linear infinite; }
  @keyframes admspin { to { transform: rotate(360deg); } }

  .chiprow { display: flex; gap: 8px; flex-wrap: wrap; }
  .chip { border: 1px solid #e6d8cb; background: #fffdfb; border-radius: 999px; padding: 6px 13px; cursor: pointer; color: #4a3a42; font: inherit; font-size: 12px; }
  .chip.on { background: #4a0e27; border-color: #4a0e27; color: #fff; }

  .row-item { display: grid; gap: 10px; padding: 14px 0; border-top: 1px solid #f7ede4; }
  .row-item:first-of-type { border-top: 0; }
  .kv { display: grid; gap: 2px; }
  .kv .k { font-size: 11px; color: #9a8890; }
  .kv .v { font-size: 13px; color: #2a1620; }
  .ltr { direction: ltr; unicode-bidi: plaintext; }
  @media (prefers-reduced-motion: reduce) { .fill { transition: none; } .loading::before { animation-duration: 2.4s; } }
`;
