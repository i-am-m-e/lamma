/**
 * The phone's account actions, over the live store. Each keeps sync in step: sign-up hands the
 * phone's progress and code to the new account; sign-in (and a password reset, which signs in)
 * saves the phone's own progress under its code before loading the account's; sign-out keeps the
 * progress on the phone under a new code; deleting the account keeps it on the phone only.
 */
import { sync } from '../sync';
import { SYNC_URL } from '../sync/config';
import * as api from './api';
import { newTotpSecret } from './keys';

const deps: api.ApiDeps = { url: SYNC_URL, fetch: (input, init) => fetch(input, init) };

export const phoneAccount: api.AccountActions = {
  checkName: (username) => api.checkName(deps, username),
  signUp: (input) => sync.signUp((own) => api.signUp(deps, { ...input, ...own })),
  signIn: (username, password) => sync.signIn(() => api.signIn(deps, username, password)),
  reset: (username, recovery, password) => sync.signIn(() => api.resetPassword(deps, username, recovery, password)),
  newSecret: () => newTotpSecret(),
  async signOut() {
    const token = await sync.signOut();
    if (token) await api.signOut(deps, token);
  },
  deleteAccount: (password) => sync.deleteAccount((username, token) => api.deleteAccount(deps, username, token, password)),
};
