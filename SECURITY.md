# Security policy

OPOS sells the tickets of conventions and holds the personal data of their attendees. If you find
a vulnerability in it, tell us privately, so that we can fix it before anyone uses it.

## Reporting a vulnerability

Report it in one of two ways:

- **On GitHub**, preferred: [report a vulnerability](https://github.com/opos-land/opos/security/advisories/new)
  in the Security tab of this repository. Only you and the team see the report.
- **By email** to [security@opos.land](mailto:security@opos.land), if you have no GitHub account.

Do not open a public issue, pull request or discussion about it, and do not tell anyone else until
the fix is released.

A report helps most when it says what is affected (an address, a route of the API, a file), the
steps that reproduce it and what an attacker gains. We read reports in English and Polish.

## What to expect

- We acknowledge your report within 3 days.
- We tell you whether we confirm it, and keep you informed while we fix it.
- Once the fix is released, we publish an advisory and credit you, if you wish.
- OPOS is free for conventions and pays no bounty.

## Scope

- The code of this repository.
- `opos.land`, `panel.opos.land`, `api.opos.land` and `admin.opos.land`.

Only the latest release is supported: production always runs it. A weakness in a service OPOS uses
but does not run, such as Supabase, a convention's payment provider or GitHub, goes to that
service.

## Testing in good faith

- Test with your own account and your own data only.
- Do not read, change or delete anyone else's data. If you come across another person's personal
  data, stop, tell us at once and keep none of it.
- Do not degrade the service: no denial of service, no load tests, no scanning that floods it.
- Do not send email to other people through the platform, and do not deceive conventions,
  attendees or the team.
- Stop at the first proof that the weakness exists.

## Safe harbor

We take no legal action against research done in good faith under the rules above and reported to
us as this policy asks, and we ask no one else to take it. If you are unsure whether something is
allowed, ask us first, through either channel.
