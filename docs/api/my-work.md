# The home cards and the simple booking flow

`GET /me/work?side=worker|customer` lists the caller's work, one card each,
the most urgent first. `state` says what the card shows:

| Side | States |
|---|---|
| worker | `ASKED`, `WAITING`, `BOOKED`, `WORKING`, `SENT`, `UNPAID`, `PAID`, `NOT_CHOSEN` |
| customer | `CHECKING`, `OPEN`, `CHOOSE`, `ASKING`, `NO_ANSWER`, `BOOKED`, `WORKING`, `FINISH`, `UNPAID`, `PAID` |

- `POST /applications/:id/accept` books the worker at once: applying was their
  yes. The other applicants are let go and told. `POST /assignments/:id/confirm`
  on booked work answers as before, for older apps.
- `POST /applications/:id/withdraw`: the worker takes a yes back.
- `POST /assignments/:id/release`: free, before the work begins. The worker for
  two hours after being booked, the customer while the worker has not seen it.
  Otherwise `409 RELEASE_NOT_FREE`; cancelling still works.
- A booking request (`POST /workers/:id/booking-requests`) is `invite_only`: no
  other worker ever sees it. The answer is due in two hours of daytime
  (22:00–08:00 does not count).
- `POST /assignments/:id/complete` works once the work has begun, even if the
  worker did not say it is done. `submit` works with check-in switched on.
- The customer may also `release` a request nobody has answered; it is closed.
- `POST /assignments/:id/resume`: the worker takes back a "done" tapped too
  early, until the customer agrees.
