import { ACCOUNTS_AR, ACCOUNTS_EN } from './accounts';
import { CAMPAIGNS_AR, CAMPAIGNS_EN } from './campaigns';
import { CLIENTS_AR, CLIENTS_EN } from './clients';
import { DASHBOARD_AR, DASHBOARD_EN } from './dashboard';
import { SHARED_AR, SHARED_EN } from './shared';
import { SHELL_AR, SHELL_EN } from './shell';

/** Each feature adds its own file with an ar and an en map holding the same keys. */
export const DICT_AR: Record<string, string> = { ...ACCOUNTS_AR, ...CAMPAIGNS_AR, ...CLIENTS_AR, ...DASHBOARD_AR, ...SHARED_AR, ...SHELL_AR };
export const DICT_EN: Record<string, string> = { ...ACCOUNTS_EN, ...CAMPAIGNS_EN, ...CLIENTS_EN, ...DASHBOARD_EN, ...SHARED_EN, ...SHELL_EN };
