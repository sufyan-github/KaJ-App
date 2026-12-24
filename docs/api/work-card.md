# Work card

A verified worker's ID card with a QR code. The code opens a web page that
needs no app and no sign-in. Both routes below need a worker's sign-in, not a
subscription.

`GET /me/work-card`

```json
{
  "isVerified": true,
  "active": true,
  "url": "https://example.com/card/ABCDE23456",
  "showPhoto": true,
  "viewsThisMonth": 23,
  "card": {
    "displayName": "Rahim U.",
    "photoUrl": null,
    "work": { "nameBn": "ইলেকট্রিশিয়ান", "nameEn": "Electrician" },
    "area": { "nameBn": "কাজলা", "nameEn": "Kazla" },
    "completedJobs": 12,
    "rating": "4.7",
    "ratingCount": 9,
    "certificates": [],
    "workPhotoUrls": []
  }
}
```

`PATCH /me/work-card` with `active` and/or `showPhoto` answers the same.
Turning the card on without an approved identity is 422 `IDENTITY_REQUIRED`.

## What is public

- Nothing until the worker turns the card on.
- Never a phone or NID number, and no free text the worker wrote (bio, photo
  captions), which could hold one. The name is shortened unless the worker
  shows the full name.
- Turning the card off drops its code. Turning it on again makes a new one,
  so a printed or lost code never works again.
- The page checks every time that the account is active and verified.
- Until the card's own photo switch is used, it follows the profile's photo
  rule.

## The page: `GET /card/:code`

Served outside `/api/v1`, as HTML, without scripts, not stored and not
indexed. A closed or wrong code is a 404 page. Limit: 60 pages a minute per
address. A view counts once an hour per address; link previews in chat apps
do not count.

## Setting it up

`PUBLIC_SITE_URL` is the website people know. QR codes then point to
`<PUBLIC_SITE_URL>/card/<code>`, and the page links to the site. The site has
to forward `/card/*` to the API's `/card/*` first. Without the variable the
codes point to the API's own address. Printed codes keep the address they were
made with, so set this before workers start sharing cards.
