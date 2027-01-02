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

- [x] Add contributing match lists to basic and advanced leader counts; verify filtered counts, public match links, pagination and phone layout.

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

# League format overview

- [x] Rename the upcoming preset to Season 1 Part 3 and end Part 2 when it starts.
- [x] Give the base board + Rise of Ix format a Stats shortcut, and show format details when a shortcut is selected.
- [x] Add the `/formats` schedule page with dates, settings and leader pools; five format tests pass and the page is checked on desktop and phone width.
- [ ] Add banner artwork for Season 1 Part 3 — waiting on the image from the user.

# League format by start time

- [x] Lock a League lobby's format to the format active when it starts (checked with a rolled-back database test).
- [x] Count League games in Stats format shortcuts by start time; eleven rule tests pass.
- [x] Add /admin/formats to add and edit formats and upload the format image.
- [ ] Verify saving and image upload while signed in as an admin — blocked because the user-managed Supabase project cannot supply a browser test session.

# Faster leader, home and match pages

- [x] Leader pages download only that leader's games; co-leader filter uses the loaded games (Rabban: 932 base, 1,515 lifetime, 780 with Baron match the database).
- [x] Home counters cached for five minutes; trend charts fetch all pages at once.
- [x] Match pages cached for a minute and refreshed in place after edits.
- [ ] Verify editing a match while signed in — blocked because the user-managed Supabase project cannot supply a browser test session.

# Account merging

- [x] /merge-account: sign in to both accounts, review, merge; database move dry-run on two real accounts and rolled back.
- [ ] Verify a full merge and reconnecting Discord/Google while signed in — blocked because the user-managed Supabase project cannot supply a browser test session.

# Same-device merge reminder

- [x] Remember the last account with a claimed name in this browser and suggest merging when an account without one signs in; snooze and never-ask options; five rule tests and desktop/phone check with a simulated sign-in.
- [ ] Verify with two real accounts on one device — blocked because the user-managed Supabase project cannot supply a browser test session.

# Discord-linked merge reminder

- [x] Show the merge pop-up on any device when the Discord sign-in is linked to a player claimed by another account.
- [ ] Verify with a real Discord sign-in — blocked because the user-managed Supabase project cannot supply a browser test session.

# League season stars

- [x] Season stars card on player profiles: per-format, leader-set and community goals with a five-tier season rank; ten rule tests, checked on nine real profiles and at phone width.
- [x] Rank thresholds rebalanced on real data: Bronze 5, Silver 10, Gold 40, Platinum 80, Diamond 120; opponents 12/30/60/85.
- [x] Animated big-star rank meter (one big star per 5 stars) with rank-up animation; checked on Shipitholla (desktop) and Curty (353px), 16 star tests pass.

# League stars daily and leader guidance

- [x] Add distinct-day and streak goals and current streak; 25 focused star/format tests pass.
- [x] Show separate played/won leader progress with hover/focus/tap explanations, legal current-format tips, and top-three rival links.
- [x] Check Shipitholla’s public profile on desktop and at 353px, including tooltip interaction and no overflow; build OK.

# New lifetime and seasonal achievements
- [x] Add daily days/streaks, unique formats/format specialist, async lobbies/weeks while preserving the 36 existing tracks.
- [x] Verify all 12 threshold ladders and real daily/format/async counts (22 read-only tests), public desktop/phone filters, unchanged old tracks and SP; build OK.

# Shared player names
- [x] Correct the five proven mixed League results, restore Bee's Discord link, and give lkchehade his own profile; SP totals checked against events and League totals against the ledger.
- [x] Public shared-name list with main-admin management; preserve capitals but use seated identity for shared names, and ask on ambiguous uploads.
- [x] Block automatic Discord-link replacement and broad player renames for watched names; database guard exercised in a rolled-back test.
- [ ] Update the external Discord bot to consult shared_player_names before attributing a result — waits on its source code, which is not in this project.

# Stars and AP ledger
- [x] Add separate Stars and AP tabs beside SP, with seasonal and lifetime views and shareable filters.
- [x] Reuse profile star scoring and unlocked achievement reward amounts without changing SP or achievements.
- [x] Verify 35 focused tests, 97 live AP/profile comparisons, nine Stars/profile comparisons, tab switching, filters, pagination and 353px layout; build OK.

# Rewards navigation cleanup
- [x] Consolidate SP into one tab with Seasonal/Lifetime controls; keep legacy links and Recruiters.
- [x] Add tab-specific explanations and preserve player title colors and tournament champion trophies.
- [x] Verify 21 focused tests, desktop/353px interactions, historical seasons, legacy links, title colors and champion trophies; build OK.

# Seasonal SP synchronization
- [x] Rebuild non-legacy seasonal SP from event history without changing lifetime totals or historical legacy standings.
- [x] Keep bot awards, site awards, reversals and player/season moves synchronized without double-counting.
- [x] Verify rollback-only trigger cases, zero mismatched/missing seasonal rows, 21 Rewards tests and Spellcastermax’s 15,580 seasonal / 15,660 lifetime / 80 Season 0 display on desktop and phone; build OK.

# SP and AP source breakdowns
- [x] Add read-only source previews to SP/AP ledger totals for the selected period.
- [x] Show every SP/AP source on player profiles with period controls and clear adjustment labels.
- [x] Verify 24 source-sum/AP comparisons per period group, 24 focused tests, desktop/phone hover/focus/tap and historical season controls; build OK.

# Sandbox rank changes and starting Elo
- [x] Show before-and-after rank and Elo for simulated and official recent-match results.
- [x] Add an adjustable simulated starting Elo while keeping official replay at 1000.
- [x] Reuse player title colors in recent matches; test calculations and desktop/phone display.

# Sandbox recent-match filters
- [x] Add shareable LFG/match ID search and signed-in My games filtering without changing replay ranks.
- [x] Verify exact claimed-key filtering and combined searches in 17 tests; ID search, reload, empty states and desktop/phone interactions checked. Live signed-in checks unavailable for the user-managed Supabase connection.

# Lobby page loading
- [x] Show the lobby as soon as its main record arrives; stalled or failed loads show a retry instead of an endless spinner.
- [x] Run follow-up lookups together, reuse linked match results, fetch title colors only for listed players, and refresh only the changed part on live updates.
- [x] Verify 4 loading tests, linked/started lobbies on desktop and phone, and failed-load retry.

# Achievement pages
- [x] Link profile AP sources and explain unlocked tier requirements.
- [x] Add achievement pages with seasonal/lifetime views, per-tier holders and first unlocks.
- [x] Derive historical dates safely and check counts against current achievements.
- [x] Check tests, desktop/mobile views and build.

# Personal 2026 recap
- [x] Build scoped yearly statistics and import-exclusion tests.
- [x] Add recap link, personal page and coordinated once-dismissed popup.
- [x] Verify live-data totals, desktop/mobile recap, match navigation and build.
- [ ] Verify automatic popup and account-wide dismissal with a real sign-in — blocked because the user-managed Supabase connection cannot supply a browser session.

# Recap insights and mobile sharing
- [x] Add leader/mode performance and historical Elo rival expectations.
- [x] Add personalized 1080×1350 image with branding and .cc referral link, preview, download and mobile sharing.
- [x] Clarify VP score comparisons and verify 9 tests, real-player insights, PNG download and 353px layout.
- [ ] Verify native mobile share sheet on a real supported phone — unavailable in headless desktop Chromium.
