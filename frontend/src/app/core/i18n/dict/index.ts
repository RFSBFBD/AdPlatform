import { DASHBOARD_AR, DASHBOARD_EN } from './dashboard';
import { SHARED_AR, SHARED_EN } from './shared';
import { SHELL_AR, SHELL_EN } from './shell';

/** Each feature adds its own file with an ar and an en map holding the same keys. */
export const DICT_AR: Record<string, string> = { ...DASHBOARD_AR, ...SHARED_AR, ...SHELL_AR };
export const DICT_EN: Record<string, string> = { ...DASHBOARD_EN, ...SHARED_EN, ...SHELL_EN };
