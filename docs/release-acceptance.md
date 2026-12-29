# Release acceptance checklist

This checklist is for owner acceptance after the CI run for the final PR head is green. It does not replace automated tests.

## 1. Standalone website

- [x] Automated browser suite: standalone website booted without requiring Telegram; all 7 website/Telegram-bridge scenarios passed in the latest PR CI run. Owner should still repeat this on a real browser.
- [ ] Complete Google sign-in, reload, confirm the session persists, sign out, and sign in again.
- [ ] Confirm the website does not require opening a Telegram Mini App.
- [ ] Test browser zoom at 125%, 150% and 200%; controls and text must remain usable.
- [ ] Check narrow mobile, tablet and desktop layouts; no horizontal overflow or clipped dialogs.
- [ ] Verify keyboard focus is visible and reduced-motion preferences are respected.

## 2. Game flows

- [ ] Open a solo game, play, finish, and confirm the result and best score persist.
- [ ] Create a multiplayer room, invite/join with a second account, play a complete match, and verify both players see the same state and result.
- [ ] Test bot-filled rooms, rematch, leave/forfeit, reconnect and reload.
- [ ] Confirm profile statistics and leaderboard values match completed games.
- [ ] Report any game that behaves differently on iOS Safari, Android Chrome or desktop browsers.

- [x] Automated full-catalogue browser run passed for all games in the current 63-game catalogue on the latest PR CI run.

Automated coverage does not replace owner acceptance. It should still include at least one real two-account multiplayer match.

## 3. Languages and writing direction

- [ ] Test all four complete translations: English, Persian, French and Russian.
- [ ] Verify Persian is RTL and mixed English usernames, numbers and game labels remain readable.
- [ ] Check long labels, dialogs, game instructions, error messages and leaderboard names at mobile width.
- [ ] Do not mark the product as 100-language ready yet: the catalogue has 100 targets, but only 4 dictionaries are complete. The remaining 96 need translation, native review and layout checks before they can be enabled.

## 4. Production operations

- [ ] Configure production Google OAuth client ID, secret and exact redirect URI.
- [ ] Verify HTTPS and HSTS on the real deployment.
- [x] Created a dedicated private R2 bucket `game-bot-backups`; uploaded, retrieved, decrypted and verified a synthetic encrypted restore fixture through the Cloudflare API, then deleted the test object. This validates the remote object-storage path only, not the application's production S3 credentials or a real SQLite database restore.
- [ ] Configure the application's production S3-compatible credentials and encryption key in the deployment secret store; confirm a real scheduled database backup reaches the private bucket.
- [ ] Restore an actual encrypted SQLite backup into a separate test environment and verify integrity, accounts, room history and schema.
- [ ] Confirm secrets are only in the deployment secret store and never in repository files or client bundles.
- [ ] Confirm monitoring, health checks, retention and incident contacts.

## 5. Release decision

- [x] PR head `9fff5bbc8cbe16d22b00ac9fc1455c2de416db31` passed all three CI jobs in run [52500813164](https://github.com/arazshirafkan/game-bot/actions/runs/52500813164): `test`, `browser` and `image`. The run includes npm tests (including the i18n template pipeline), server tests, build, site tests, WCAG 2.2 AA audit, focused interaction regressions, complete UI browser suite, all 63 catalogue games and Docker image build.
- [x] CI evidence artifacts were uploaded for translation coverage, dependency audit and browser screenshots.
- [ ] Review the six development-toolchain advisories (4 moderate, 2 high) in the dependency-audit artifact for the latest run; production dependency audit gate passed with no production vulnerabilities.
- [ ] Owner has reviewed the CI report and completed the checks above.
- [ ] Translation coverage is accurately stated in product copy.
- [ ] Owner explicitly approves merging and deployment.

Until the final approval, keep the PR unmerged and do not point production traffic or production data at this branch.
