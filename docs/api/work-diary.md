# Work diary

A worker's private record of days, earnings, debts and expenses, also for work
found outside KAAJ. Only the owner can read it: there is no admin or public
route, and it is deleted when the account is purged.

| Route                       | Subscription | What it does                          |
| --------------------------- | ------------ | ------------------------------------- |
| `GET /me/work-diary?month=` | Never needed | One month (`2026-12`), default: now   |
| `PUT /me/work-diary/:id`    | `WORK_DIARY` | Creates or replaces an entry          |
| `DELETE /me/work-diary/:id` | Never needed | Removes an entry; twice is fine (204) |

- The phone picks the entry id (UUID), so a write made offline and sent twice
  stays one entry. Someone else's id answers 404.
- Request money is a whole number of poisha; answers use strings, as elsewhere.
- `receivedPoisha` includes any advance and can't exceed `amountPoisha`. Days
  after tomorrow (Dhaka) are refused.
- `source` is `SELF` for what the person wrote and `KAAJ` for cash the customer
  confirmed on a KAAJ job. `KAAJ` items are read from payments, not copied, and
  can't be edited.
- `outstandingPoisha` is what is still owed from every month.
- The migration adds the `WORK_DIARY` access rule. Turning that rule off in the
  admin console makes writing free.
