# AG12 Real Browser E2E Verification Report

> **Verification Scope**: Offline Mock Fixture (`--fixture` / `createAppServer`) & Teaching Simulation Mode on isolated port `4330` (`work/antigravity/ag12-sql-integration/e24/`). **ZERO live SQL Server writes**; port `4274` untouched.

- **Started**: `2026-12-15T14:44:23.378Z`
- **Finished**: `2026-12-15T14:45:28.439Z`
- **Browser**: Microsoft Edge (headless Playwright Chromium)
- **Result**: **15/15 PASSED** (0 failed)
- **Screenshots Captured**: 20 (in `evidence/screenshots/`)

## Check Results

| Scenario | Check | Status | Detail |
|---|---|---|---|
| B | Legacy 4-table DB read-only Object Explorer expand | **PASS** | XiangNong_Lab without E24FourTables expanded to all 4 tables |
| B | Protected DB Properties dialog | **PASS** | Opens cleanly with clear Chinese read-only protection banner |
| C/J | Protected DB write protection & clear Chinese disabled reason | **PASS** | Backup disabled with reason: 当前是已有实验数据库，已进入只读保护。 |
| F | Web SSMS Backup History distinct states | **PASS** | Displays native_ssms, prior_round, current_round, history_without_file, file_without_complete_history without generic empty message |
| E | Win11 File Explorer navigation, sorting, properties, filtering & delete protection | **PASS** | Verified 5 entries, breadcrumbs, Back/Forward/Up, 4-column sort, F5, Properties, real file read-only, virtual bin isolation |
| G/H | SSMS Restore Device Picker & Header/Chain Verification | **PASS** | Matched Explorer file list, verified HEADERONLY plan, REPLACE unchecked by default |
| D/M | Teacher 3-choice switcher, independent space XN24_S2 & browser reload persistence | **PASS** | Persisted {"spaceId":"XN24_S2","root":"XN24_S2","envMode":"real"} after reload |
| D | Mode switching between existing read-only and simulation | **PASS** | Cleanly switched XN24_S2 -> view_existing -> simulation |
| L | Zero console/page errors (Mock Fixture 1920x1080) | **PASS** | 0 pageerrors, 0 console.errors |
| L | Non-regression: Opening, Living Office, Role Q&A, Shoulder Transition, F7 & F8 | **PASS** | All cinema, office, transition, and pause controls verified |
| L | Desktop window management | **PASS** | Drag, 4-edge & 4-corner resize, maximize, restore, taskbar switching |
| I/K | Simulation 4-table setup, Backup Dialog & cross-window Explorer refresh | **PASS** | Created XiangNong_Lab, ran 01, backed up XiangNong_Lab.bak, verified in Explorer |
| L | Resolution 1920x1080 layout & zero-error check | **PASS** | Zero horizontal overflow, dialogs within bounds, 0 console/page errors |
| L | Resolution 1366x768 layout & zero-error check | **PASS** | Zero horizontal overflow, dialogs within bounds, 0 console/page errors |
| L | Resolution 1024x768 layout & zero-error check | **PASS** | Zero horizontal overflow, dialogs within bounds, 0 console/page errors |

## Visual Evidence Screenshots

| File | Description | Viewport | Mode |
|---|---|---|---|
| `screenshots/01-mock-db-properties-readonly.png` | Protected Legacy DB Properties (Read-Only) | 1920x1080 | offline_mock_fixture |
| `screenshots/02-mock-disabled-backup-reason.png` | Protected DB Tasks->Backup Disabled with Chinese Reason | 1920x1080 | offline_mock_fixture |
| `screenshots/03-mock-backup-history-states.png` | Web SSMS Backup History 6-State Distinction | 1920x1080 | offline_mock_fixture |
| `screenshots/04-mock-explorer-backup-dir.png` | Windows 11 File Explorer Authorized Backup Directory | 1920x1080 | offline_mock_fixture |
| `screenshots/05-mock-explorer-properties.png` | Explorer Right-Click Properties on Real Backup File | 1920x1080 | offline_mock_fixture |
| `screenshots/06-mock-ssms-device-picker.png` | SSMS Restore Device Picker (Identical File List to Explorer) | 1920x1080 | offline_mock_fixture |
| `screenshots/07-mock-ssms-restore-verified.png` | SSMS Restore Dialog Verified Header & Unchecked REPLACE | 1920x1080 | offline_mock_fixture |
| `screenshots/08-mock-env-switcher-3choice.png` | Teacher 3-Choice Environment Switcher | 1920x1080 | offline_mock_fixture |
| `screenshots/09-mock-independent-space-xn24s2.png` | Independent Lab Space XN24_S2 Active | 1920x1080 | offline_mock_fixture |
| `screenshots/10-sim-opening-cover.png` | Opening Animation & Cover | 1920x1080 | simulation |
| `screenshots/11-sim-living-office-qa.png` | Living Office & Role Q&A UI | 1920x1080 | simulation |
| `screenshots/12-sim-shoulder-transition.png` | Over-the-Shoulder Transition to Desktop | 1920x1080 | simulation |
| `screenshots/13-sim-f7-f8-pause.png` | F7 Quiet & F8 Full Pause Overlay | 1920x1080 | simulation |
| `screenshots/14-sim-ssms-backup-dialog.png` | Simulation SSMS Backup Dialog | 1920x1080 | simulation |
| `screenshots/15-vp-1920x1080-ssms.png` | SSMS Layout at 1920x1080 | 1920x1080 | offline_mock_fixture |
| `screenshots/16-vp-1920x1080-explorer.png` | Explorer Layout at 1920x1080 | 1920x1080 | offline_mock_fixture |
| `screenshots/15-vp-1366x768-ssms.png` | SSMS Layout at 1366x768 | 1366x768 | offline_mock_fixture |
| `screenshots/16-vp-1366x768-explorer.png` | Explorer Layout at 1366x768 | 1366x768 | offline_mock_fixture |
| `screenshots/15-vp-1024x768-ssms.png` | SSMS Layout at 1024x768 | 1024x768 | offline_mock_fixture |
| `screenshots/16-vp-1024x768-explorer.png` | Explorer Layout at 1024x768 | 1024x768 | offline_mock_fixture |
