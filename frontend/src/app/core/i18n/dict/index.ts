import { SHELL_AR, SHELL_EN } from './shell';

/** Each feature adds its own file with an ar and an en map holding the same keys. */
export const DICT_AR: Record<string, string> = { ...SHELL_AR };
export const DICT_EN: Record<string, string> = { ...SHELL_EN };
