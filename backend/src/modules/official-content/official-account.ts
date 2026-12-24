/**
 * The "KAAJ team" account: what staff add from the console belongs to it, so
 * nothing is ever posted in a real person's name. It has no phone and no
 * password, so nobody can sign in as it; the console answers for it.
 */
export const OFFICIAL_ACCOUNT_EMAIL = "team@official.kaaj.invalid";
export const OFFICIAL_ACCOUNT_NAME = "KAAJ টিম";

export const isOfficialAccount = (user: { email: string | null }) =>
  user.email === OFFICIAL_ACCOUNT_EMAIL;
