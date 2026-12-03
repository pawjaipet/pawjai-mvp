# Dog birth month and dynamic age

## Database: applied

Migration `20261124124610_dog_birth_month_source_of_truth.sql` applied directly to linked production database and recorded in migration history. Historical migration drift exists; do not blindly push all older migrations.

- `dogs.birth_month`: canonical date encoded as the first of the month, not an exact birthday.
- `dogs.birth_month_estimated`: whether the month is estimated; all backfilled records marked estimated because provenance does not establish certainty.
- Original `age_months` retained as a deprecated compatibility snapshot, not the source for display or filtering.
- 136 records inspected; 132 received birth months, 4 remained unknown. Of 132, 11 used existing birth_date traits (original day-level traits retained); 121 used upload month minus legacy age.
- Historical age edits were not present in audit metadata. Backfilled months are estimates using the saved age and creation date, not proof of the original age at upload. Do not present them as verified birthdays.
- Private snapshot `private.dog_birth_month_backfill_20261124` preserves IDs, original ages/timestamps and birth traits for all 136 records. No public API access granted.
- Database validates first-day/month representation and rejects future months. Legacy inserts derive a birth month from age at creation; an explicitly changed legacy age on update derives an estimate at update time. Unchanged legacy ages do not shift birth dates.

## Application

Shared create/edit forms now use month/year and an estimated checkbox. Blank is allowed (unknown). Shared `utils/dog-age.ts` calculates calendar-month age in Asia/Bangkok on read; no scheduled age increment job is needed. Updated swipe cards, dog cards, dog details, adopted passports, preference filters and exports. Removed stale SQL age filters before the shared dynamic filter. Imports prefer birth months; sheet reimports do not overwrite an existing birth month with old snapshot age.

Canonical null birth month stays unknown even when a legacy age exists. Only pre-migration objects without the new property use a legacy upload-date fallback.

Generated current public-schema types to `/tmp/pawjai-birth-month-generated-types.ts` and reconciled dog birth fields into the existing curated `types/database.ts`; retained unrelated local types/helpers.

## Verification / rollout

- Unit coverage: month progression, Thailand year boundary, leap-month transition, legacy conversion, unknown values, invalid/future values, birth-based filters, create-action persistence and validation.
- `scripts/check-dog-birth-month.sql` passed against production inside a rollback-only transaction (save, future rejection, non-first-day rejection, clearing unknown). No test profiles created.
- Database post-check: 132 birth months, 4 unknown, 0 future months, 136 preserved originals.
- Security advisor reports existing disabled leaked-password protection only; no database security warning introduced.
- Full `npm run verify` completed: typecheck passed, 295 tests passed, lint had 0 errors/18 warnings. Dependency audit exited successfully at the configured high threshold, but reports one moderate Next.js advisory group. This change does not fix dependency advisories.
- Browser verification on 2026-11-30 against local app and live data: Bow displays 1 yr 10 mo from January 2025; signed into TMTRD and opened the actual create-dog form. Confirmed native month input accepts 2025-04 and rejects 2999-01 as range overflow. Cleared the input afterward; did not submit or create a test dog. Create-save persistence is covered by action tests and rollback-only database tests, not a newly submitted browser draft.
- Application changes remain uncommitted/undeployed. Do not claim production UI is updated until deployed.

Keep the separately paused AI onboarding/fill-gap prototype unchanged. Preserve unrelated dirty files when committing this work.
