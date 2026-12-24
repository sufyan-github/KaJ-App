# Book again

`GET /me/past-workers`: for customers. Needs a sign-in, not a subscription.
Up to 10 workers who finished a job for the person, latest first, each once.

```json
{
  "items": [
    {
      "workerId": "…",
      "displayName": "Karim Mia",
      "photoUrl": null,
      "lastJob": {
        "assignmentId": "…",
        "title": "Fix the kitchen tap",
        "categoryId": "…",
        "categoryIcon": "tools",
        "skillId": null,
        "location": { "id": "…", "nameBn": "কাজলা", "nameEn": "Kazla" },
        "pricePoisha": "50000",
        "durationMinutes": 120,
        "completedAt": "2026-12-12T09:00:00.000Z"
      }
    }
  ]
}
```

- Only workers who can be booked now: active, identity verified, not blocked
  either way. Jobs posted for a business, and jobs in a category or area that
  is switched off, are left out.
- `pricePoisha` is null for work paid by the hour, day or month.

`POST /workers/:workerId/booking-requests` is the same as for a first booking
and needs the same subscription. `repeatOfAssignmentId` (optional) names the
finished job. In the same area the new job then keeps that job's check-in
place. In another area the customer's saved pin is used only when it is their
own area. The finished job must be between the same two people, or it is a 404.

The worker is told that a past customer is calling. `GET /assignments` and
`GET /assignments/:id` carry `isRepeatCustomer`, true only for the worker and
only while the request waits for their answer.
