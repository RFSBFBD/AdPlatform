import { ACCOUNTS_AR, ACCOUNTS_EN } from '../../core/i18n/dict/accounts';
import { registerDict } from '../../core/i18n/registry';

/**
 * Registers the accounts dictionary the moment any accounts module is imported.
 * The dictionary travels with the accounts page (kept out of the initial bundle), and this line makes
 * the pure helpers in this folder (data coverage, sync outcome, provider guides) translate on their own.
 */
registerDict(ACCOUNTS_AR, ACCOUNTS_EN);
