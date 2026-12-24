# Modules and subscriptions

Which parts of KAAJ need a subscription. The server decides; the app reads
`GET /subscriptions/me` and shows a paywall only where it says so.

| Module    | What it covers                                                   | Subscription                                |
| --------- | ---------------------------------------------------------------- | ------------------------------------------- |
| Work      | posting jobs, applying, hiring, direct contact, worker discovery | **Paid** (when the subscription gate is on) |
| Learn     | learning opportunities, training, mentors, consultations         | Free                                        |
| Community | groups, sessions, announcements                                  | Free                                        |
| Business  | business profiles, partners, collaboration requests, Ideas       | Free (owner decision, R1)                   |

AI features (P4, for example `AI_IDEA_ANALYSIS`) have their own feature keys and
stay subscriber-only, even though they live next to Business and Ideas.

`GET /subscriptions/me` returns, among other fields:

```json
{
  "accessActive": false,
  "freeModules": ["LEARN", "COMMUNITY", "BUSINESS"],
  "moduleAccess": {
    "WORK": false,
    "BUSINESS": true,
    "LEARN": true,
    "COMMUNITY": true
  }
}
```

- `moduleAccess.WORK` follows `accessActive`; the other three are always `true`.
- A Work route without access answers 403 `SUBSCRIPTION_REQUIRED`.
- A feature key starting with `LEARN_`, `TRAINING_`, `COMMUNITY_` or `BUSINESS_`
  is never gated, whatever the flags or access rules say. Any other key counts
  as Work, so a typo can only make something stricter.

## A charge nobody uses

The operator takes the price every day, also when nobody opens the app.

- After **7 days** without use, `GET /subscriptions/me` returns
  `awayNotice: { daysAway, autoStopDays }` from the next time the app is opened,
  while the operator still charges. `POST /subscriptions/charge-notice/seen`
  answers it; stopping the charge also clears it. Nothing is sent by SMS.
- After **30 days** without use the API stops the charge at the operator itself.
  `autoStopped: { at, daysAway }` then says so until it is answered with the
  same call, or until the next subscription.
- A deleted account's charge is stopped in the next run, and its number is kept
  until the operator has confirmed that.

Use means any signed-in request (`subscription_activity.last_open_at`). A
password login, a new account and a new subscription count too; the latest of
them decides. Accounts from before this migration count from the migration.

`IdleChargeRunner` looks every 15 minutes, only where `RUN_SCHEDULERS` is on.
When the operator does not confirm, nothing changes here and it is asked again
after 1, 2, 4, 8, 16, then every 24 hours, without an end; five failures in a
row end the run. Each stop writes one audit row `subscription.auto-stopped`
without an actor (user id, days, reason, attempts; no phone number). To find
charges that could not be stopped, look for `stop_attempts > 0`.

Code: `backend/src/modules/subscriptions/subscription-feature.ts`
(`FREE_MODULES`, `moduleForFeature`).
