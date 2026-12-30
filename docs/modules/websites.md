# Websites desk

Its own space. Every night it finds local businesses whose map listing has no website of their own, builds each one a
site, and by morning has a text ready that sends the owner the link with your price. Find, build, pitch, invoice.

- **Find** (`websites.find`, 1:17 am): searches Google Maps listings in `area` for a few `categories` each night, in
  turn. Keeps open businesses with a phone, at least `minReviews` reviews and a `minRating`, and no website of their
  own (a Facebook, Yelp or old Google business page doesn't count). Chains and businesses already found are skipped.
- **Build** (`websites.build-site`): a tool-less writer writes the words; code refuses claims the listing can't back
  up (licensed, insured, free, prices, guarantees, years in business, "best", arrival times, phone numbers, links) and
  builds a one-page site with the listing's phone, hours, address and real reviews. No scripts, no outside files.
- **Pitch**: once `siteBaseUrl` is set, the text (`pitchText`, with `{me}`, `{business}`, `{link}`, `{price}`) goes
  to Approvals. After your yes you send it yourself from your phone. Nothing is texted for you.
- **Invoice**: mark a business `said_yes` and the invoice (`price`, `paymentLink`, due in `invoiceDueDays`) goes to
  Approvals. After your yes you send it yourself.
- **Morning note** (`websites.morning`, 6:53 am): what was built overnight and what waits for your yes.

Going live: buy a web address, point it at the server (an A record to its IP), then run `./aos sites yourdomain.com` on
the server. Each site is then at https://yourdomain.com/<site name>, served read only with HTTPS, kept out of search
results until sold. `./aos sites off` turns it off.

Setup: `providers.places: google` and `GOOGLE_PLACES_API_KEY` (Google Cloud console, Places API (New)). Set `area`,
`yourName`, `price`, and `siteBaseUrl` once sites have a public web address. Built sites show in Studio at
`/api/websites/<name>`.

Texting rules: send each text yourself, to one business at a time, and stop at the first "no" or STOP.
