# Admin control centre

What an administrator can change without a release. Code:
`backend/src/modules/feature-switches` and `admin-ops/config-rules.ts`.

## Feature switches

`GET /admin/flags` lists only switches the API obeys. `PUT /admin/flags/:key`
(ADMIN) takes `isEnabled`, `rolloutPercent`, `reason`, `confirm` and
`expectedUpdatedAt`. An unknown or unused key is 404.

| Key                           | Off means                                                         | Partial rollout |
| ----------------------------- | ----------------------------------------------------------------- | --------------- |
| `subscriptions_enabled`       | Work features need no plan                                        | No              |
| `module_entitlements_enabled` | Any active plan unlocks everything                                | No              |
| `checkin_enabled`             | Work is completed without location check-in                       | No              |
| `recurring_jobs_enabled`      | No recurring jobs are generated                                   | No              |
| `featured_jobs_enabled`       | Featured jobs are not listed first                                | No              |
| `chat_enabled`                | No new conversations or messages; old ones can be read            | No              |
| `disputes_enabled`            | No new disputes; open ones continue                               | No              |
| `business_module_enabled`     | No new businesses, offerings, partners or collaboration           | Yes             |
| `learn_module_enabled`        | No course, mentor, opportunity or consultation browsing or starts | Yes             |
| `community_module_enabled`    | No new groups, joins, group sessions, events or announcements     | Yes             |
| `ai_features_enabled`         | AI answers 503 `AI_DISABLED` (it also needs `AI_ENABLED`)         | Yes             |

- Routes marked `@RequiresFeature` answer 403 `FEATURE_DISABLED`. Leaving,
  cancelling, withdrawing and reading what a person already has stay open.
- A person always gets the same answer for one switch and percentage.
- `GET /auth/session` returns `flags` as they apply to that person. The current
  mobile app does not read them, so its buttons stay visible until a release.

## Settings

`GET /admin/config` is readable by ADMIN and FINANCE; only ADMIN changes it.
Every change is validated, needs a reason and `confirm`, and keeps a revision.

- `platform.fees` is the only source of the global fee, for contracts and for
  payments. A `GLOBAL` row in `fee_rules` is ignored.
- `cancellation.policy` sets the penalty tiers and after how many strikes in
  how many days an account is suspended.
- `app.notice` is the home notice. `GET /app/notice` (public) returns
  `{ "notice": null }` or `{ titleBn, titleEn, bodyBn, bodyEn, endsAt }`.

## Adding content

ADMIN and MODERATOR can add a job, a learning opportunity, a business, a public
group and an event (`POST /admin/jobs`, `/learning-opportunities`,
`/businesses`, `/community/groups`, `/sessions`). The fields and rules are the
app's own, plus a `reason`. Everything is published at once.

- It belongs to one "KAAJ টিম" account, made on first use. It has no phone or
  password, so nobody can sign in as it, and nothing is posted in a real
  person's name.
- `POST /admin/applications/:id/approve` and `/decline` work only on that
  account's jobs and learning. Anyone else's applications answer 404: hiring
  stays the poster's decision.
- Not there yet: reading chat messages sent to that account, recording learning
  sessions for its learners, and women-only or private groups.
