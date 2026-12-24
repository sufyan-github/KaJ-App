# Today's jobs

`GET /me/today-jobs`: the worker's home. Needs a sign-in, not a subscription.

```json
{
  "hasArea": true,
  "near": { "openCount": 5, "newCount": 3, "items": [] },
  "farther": { "openCount": 2, "items": [] }
}
```

- Only open jobs that ask for one of the person's skills, or that name no
  skill in their line of work. Jobs they applied to, their own and those of
  blocked people are left out. Without skills, every open job counts.
- Near is the person's own area and areas whose centre is within 3 km.
- New means published since the start of yesterday in Dhaka.
- `near.items` holds up to 3 jobs, `farther.items` up to 2, nearest first.
- Each item is a job as in `GET /jobs` with `isNew`, `fitsSkill`, `fitsTime`
  (null without a time) and `distanceKm`.
- `distanceKm` is between the centres of two areas, never from the job's own
  pin, which would give the address away. It is null when an area has no
  coordinates: fill those in the admin console's locations.
