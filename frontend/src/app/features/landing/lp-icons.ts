/**
 * Custom icon set for the landing page. 24x24, 1.6 stroke. Elements with class "ac" use the accent colour,
 * so each icon is two-tone. Static trusted strings only (no user input).
 */
export const LP_ICONS: Record<string, string> = {
  layers: '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path class="ac" d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5" opacity=".5"/>',
  workspace: '<rect x="3" y="4" width="8" height="7" rx="2"/><rect x="13" y="4" width="8" height="7" rx="2" opacity=".5"/><rect x="3" y="13" width="8" height="7" rx="2" opacity=".5"/><circle class="ac" cx="17" cy="16.5" r="2.2"/><path class="ac" d="M13.5 21c.5-2 2-3 3.5-3s3 1 3.5 3"/>',
  link: '<path d="M9.5 14.5 14.5 9.5"/><path class="ac" d="M11 6.5 12.7 4.8a3.5 3.5 0 0 1 5 5L16 11.5"/><path class="ac" d="M13 17.5l-1.7 1.7a3.5 3.5 0 0 1-5-5L8 12.5"/>',
  engine: '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="12" r="2.4" class="ac"/><path d="M7 6.5c5 0 5 5.5 9.6 5.5M7 17.5c5 0 5-5.5 9.6-5.5"/><path d="M12 12h.01" class="ac"/>',
  tag: '<path d="M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-8.5 8.5a1.5 1.5 0 0 1-2.1 0L3 12Z"/><circle class="ac" cx="8" cy="8" r="1.6"/><path class="ac" d="m11 14 2 2 3.5-4"/>',
  gate: '<path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6L12 3Z"/><path class="ac" d="M8.5 12h7M10 9.5h4M10.5 14.5h3"/>',
  team: '<circle class="ac" cx="12" cy="8" r="3"/><path class="ac" d="M6.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="4.8" cy="10" r="2" opacity=".55"/><circle cx="19.2" cy="10" r="2" opacity=".55"/>',
  looker: '<rect x="3" y="3" width="18" height="14" rx="2.5"/><path class="ac" d="M7 13v-3M11 13V7M15 13v-4"/><path d="M8 21h8M12 17v4"/>',
  tabs: '<rect x="3" y="5" width="12" height="9" rx="2"/><rect x="9" y="10" width="12" height="9" rx="2" class="ac"/><path d="M6 8h6" opacity=".6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle class="ac" cx="9" cy="9" r="1.2"/><circle class="ac" cx="15" cy="15" r="1.2"/><circle cx="12" cy="12" r="1.2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path class="ac" d="M12 7v5l3.2 2"/><path d="M12 3.5V2M21 12h1.5" opacity=".5"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6L12 3Z"/><path class="ac" d="m8.8 12.2 2.3 2.3 4.2-4.6"/>',
  null: '<circle cx="12" cy="12" r="8.5"/><path class="ac" d="M7 17 17 7"/><path d="M9.5 9.5c.6-1 1.5-1.5 2.5-1.5 1.7 0 2.7 1.7 2.7 4s-1 4-2.7 4c-1 0-1.9-.5-2.5-1.5" opacity=".5"/>',
  key: '<circle class="ac" cx="8" cy="12" r="3.5"/><path d="M11.5 12H21M17 12v3M20 12v2"/>',
  plug: '<path d="M9 3v5M15 3v5"/><path class="ac" d="M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0V8Z"/><path d="M12 17v4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
};
