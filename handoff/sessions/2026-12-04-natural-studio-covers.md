# Selective natural studio cover photos

The founder requested softer, neutral grey-white studio backgrounds for distracting shelter cover photos, following the approved Daniel sample. The rejected warmer beige batch is not included.

## Scope

- Reviewed 58 public dogs (56 available at the 29 November inventory check). Applied 23 reviewed cover edits; 35 dogs retain their originals.
- Grass, yard, field and existing studio portraits stay original. Video covers and adopted dogs stay original. WhiteEgg and Yala were excluded after fidelity review.
- Only the first photo on discovery cards and public dog galleries is replaced. Subsequent gallery media, stored originals, admin editing and social metadata remain unchanged.
- No database migration, record update or B2 upload. This is a selective presentation change, not a randomized A/B experiment or an engagement claim.

## Implementation and review records

- `utils/data/dog-studio-covers.json`: exact dog ID, original media ID/URL and replacement path. A later cover change or non-available status automatically disables the replacement.
- `public/dog-covers/studio-v1/`: 23 compressed WebP assets, about 1.66 MB combined. Each was visually compared against its original; the original Daniel edit is reused.
- `handoff/context/studio-covers-2026-11-29.json`: full catalogue decisions and original-source hashes.
- `handoff/context/studio-covers-prompt-2026-11-29.txt`: neutral backdrop prompt and dog-specific fidelity instructions.
- Edited photos show a Thai/English background-edit label, with a link to the original on dog detail. Failed or slow edits fall back to the original. Cached images that load before hydration display immediately.

## Validation

- `npm run verify`: passed, 299 tests after integration with main's dog-birth-month fix; 16 existing lint warnings, no lint errors. Audit reports one moderate Next.js dependency advisory group; the configured high-severity gate passes.
- Release follow-up on 5 December: the audit newly flagged GHSA-37g9-w4hg-h9qr in the existing transitive `ws` dependency. Updated only its lockfile entry from 8.21.0 to 8.23.1 within Supabase Realtime's existing permitted range, in a separate release-check commit. No dependency API or application logic changed.
- `npm run build`: passed after the installed Next.js security-notice retry. Next.js recommends a security upgrade; dependencies were kept outside this cover-photo change.
- Local production build checked at a 390 x 844 mobile viewport: Daniel and Omega edited covers, Daniel English/Thai labels and original link, unchanged Daniel gallery photos, Thalia's original outdoor cover, and Nana's edited feed cover. No real booking, save or donation was submitted.
- Seven focused regression tests cover selection guards, unchanged media, asset decoding/size, cached-image hydration, failed/slow fallback, bilingual disclosure and link placement.

## Rollback

Remove a dog's entry from `utils/data/dog-studio-covers.json` to restore its original immediately on the next deployment. Revert this release commit to remove all overrides. Stored source media is unchanged, so no data restoration is necessary.
