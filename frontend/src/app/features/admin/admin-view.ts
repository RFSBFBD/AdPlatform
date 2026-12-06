/** The console's pages. Kept in its own file so pages can type their "go to page" output without importing the shell. */
export type AdminView =
  | 'overview'
  | 'analytics'
  | 'agencies'
  | 'trials'
  | 'plans'
  | 'discounts'
  | 'inbox'
  | 'whatsapp'
  | 'ai'
  | 'assistant';

export const ADMIN_VIEWS: AdminView[] = [
  'overview',
  'analytics',
  'agencies',
  'trials',
  'plans',
  'discounts',
  'inbox',
  'whatsapp',
  'ai',
  'assistant',
];
