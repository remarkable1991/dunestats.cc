# Match-linking and uploader fixes

# Match rating corrections

- [x] Correct SANDWORM-LASGUN-6094 using the renamed player’s true pre-match ratings across all three tracks.
- [x] Recalculate automatically during future admin player renames, atomically with identity/SP transfers.
- [x] Add an admin recalculation control with correction details.
- [x] Verify twelve corrected deltas, repeat-run safety, permissions, automatic rename recalculation (rolled back), and desktop/mobile match display; thirteen existing rating tests also pass.
- [ ] Verify the signed-in admin buttons — blocked because the user-managed Supabase project cannot supply a browser test session.

- [x] Clear lobby links and restore waiting-for-result state when a match is deleted; clean existing stale links.
- [x] Resolve uploaders through claimed ratings, Discord mappings, then account profiles.
- [x] Require an explicit League lobby confirmation or “None of these” before submitting ambiguous uploads.
- [x] Run focused tests, typecheck/build checks, and browser verification.

# Tournament activity

- [x] Include seated players' pending votes and started games without results alongside their reviews.
- [x] Share the activity count across the panel and navigation, with table links and clear statuses.
- [x] Pass nine classification tests and verify desktop/mobile signed-out views and a real ongoing table link.
- [ ] Verify the personal panel while signed in — blocked because this user-managed Supabase project cannot supply a browser test session.

# Stats format shortcuts

- [x] Add official season-format shortcuts without changing the League-only selection or restricting dates.
- [x] Preserve shareable filters across stats views and verify format selection, reset, and mobile layout; all six focused tests pass.

# League result void proposals

- [x] Ask linked-League reporters whether they want to void the result and prefill the reason.
- [x] Record the reporter's agreement and let seated players agree or disagree without changing ratings.
- [x] Show every player's vote on match and lobby pages and remind seated players to vote.
- [x] Add focused rule tests and verify the report, vote, and reminder flows.

# Stronger duplicate-match handling

- [x] Replace the global upload scan with player-keyed, normalized 4/4 and strong 3/4 duplicate detection.
- [x] Make pre-upload warnings prominent, with “Nevermind, go to that match” as the primary action and explicit submit-anyway confirmation.
- [x] Check again after saving to catch simultaneous uploads and offer navigation or safe duplicate deletion.
- [x] Add a shareable Potential duplicates filter and comparison badges to /matches.
- [x] Pass 220 tests, typecheck, verify the live filter and real-data lookup, and visually check both warning dialogs.
- [ ] Verify a real signed-in submit/delete — blocked because this user-managed Supabase project cannot supply a browser test session.
