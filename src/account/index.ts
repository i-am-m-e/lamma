/** The phone's account actions, over the live store. */
import { SYNC_URL } from '../sync/config';
import * as api from './api';
import { newTotpSecret } from './keys';

const deps: api.ApiDeps = { url: SYNC_URL, fetch: (input, init) => fetch(input, init) };

export const phoneAccount: api.AccountActions = {
  signUp: (input) => api.signUp(deps, input),
  signIn: (username, password) => api.signIn(deps, username, password),
  reset: (username, recovery, password) => api.resetPassword(deps, username, recovery, password),
  newSecret: () => newTotpSecret(),
};
