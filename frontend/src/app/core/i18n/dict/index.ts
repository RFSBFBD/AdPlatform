import { AI_CENTER_AR, AI_CENTER_EN } from './ai-center';
import { ADMIN_AR, ADMIN_EN } from './admin';
import { ADMIN_CONSOLE_AR, ADMIN_CONSOLE_EN } from './admin-console';
import { BUSINESS_PROFILE_AR, BUSINESS_PROFILE_EN } from './business-profile';
import { APPROVALS_AR, APPROVALS_EN } from './approvals';
import { SOCIAL_MEDIA_AR, SOCIAL_MEDIA_EN } from './social-media';
import { TEAM_AR, TEAM_EN } from './team';
import { AUTH_AR, AUTH_EN } from './auth';
import { CAMPAIGNS_AR, CAMPAIGNS_EN } from './campaigns';
import { CLIENTS_AR, CLIENTS_EN } from './clients';
import { DASHBOARD_AR, DASHBOARD_EN } from './dashboard';
import { SHARED_AR, SHARED_EN } from './shared';
import { SHELL_AR, SHELL_EN } from './shell';
import { MISC_AR, MISC_EN } from './misc';
import { REFRESH_AR, REFRESH_EN } from './refresh';

/** Each feature adds its own file with an ar and an en map holding the same keys. */
export const DICT_AR: Record<string, string> = { ...AI_CENTER_AR, ...ADMIN_AR, ...ADMIN_CONSOLE_AR, ...BUSINESS_PROFILE_AR, ...APPROVALS_AR, ...SOCIAL_MEDIA_AR, ...TEAM_AR, ...AUTH_AR, ...CAMPAIGNS_AR, ...CLIENTS_AR, ...DASHBOARD_AR, ...SHARED_AR, ...SHELL_AR, ...MISC_AR, ...REFRESH_AR };
export const DICT_EN: Record<string, string> = { ...AI_CENTER_EN, ...ADMIN_EN, ...ADMIN_CONSOLE_EN, ...BUSINESS_PROFILE_EN, ...APPROVALS_EN, ...SOCIAL_MEDIA_EN, ...TEAM_EN, ...AUTH_EN, ...CAMPAIGNS_EN, ...CLIENTS_EN, ...DASHBOARD_EN, ...SHARED_EN, ...SHELL_EN, ...MISC_EN, ...REFRESH_EN };
