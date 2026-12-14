# Prospect Underwriting Lab

Fictional deals, real decisions. Each case puts a student in one seat (lender, sponsor, LP, analyst) with one decision, a mandate and a deal room. They read the file, build and stress the numbers, negotiate terms, react to an event, and defend the decision to a simulated committee. Every number is computed by deterministic engines. No AI service is called and no user code is ever evaluated.

## Where things live

| Path | What |
| --- | --- |
| `src/lib/lab/cases/*` | Public case files: brief, exhibits, inputs, scenarios, mandate tests, checkpoints. Registered in `cases/index.ts`. |
| `src/lib/lab/keys/*` | Server-only answer keys: correct answers, hints, diligence responses, event, negotiator, grading, fixtures. Registered in `keys/index.ts`. Never sent to the browser before the stage unlocks. |
| `src/lib/lab/engines/*` | Calculation engines: `credit`, `lbo`, `vc`, `re`, `secondaries`, `hf`, plus specialty engines in `specialty-a.ts` (growth, infra, abl, distressed) and `specialty-b.ts` (structured, fund, vdebt, recredit). |
| `src/lib/lab/runtime.ts`, `attempt-logic.ts`, `server.ts` | Scenario assembly (base + adjustments + event), grading, attempt state machine, feature flag. |
| `src/app/lab/*`, `src/components/lab/*` | Library, case start, the runner (brief → deal room → model → terms → event → committee → debrief), drills, memo. |
| `src/app/api/lab/*` | Attempt and drill APIs. All reads and writes are scoped to the signed-in user. |
| `prisma/migrations/20261213120000_underwriting_lab` | The `LabAttempt` table (idempotent SQL). |

## Feature flag

The Lab is hidden unless `LAB_ENABLED=true` (or `1`). Admins always see it, so it can be checked in production before opening it to students.

## Catalog: 26 cases across 14 strategies

Specialist cases sit under the nearest core track. The library's **Track** filter picks the core track, and **Specialty** narrows to core-only or one specialty.

| Track | Specialty | Case | Seat | Engine | id |
| --- | --- | --- | --- | --- | --- |
| Hedge funds | Core | Northstar Retail | Long/short equity analyst | `hf` | `northstar-retail` |
| Hedge funds | Core | Redwood Merger | Event-driven analyst | `hf` | `redwood-merger` |
| Hedge funds | Core | Signal Fleet | Long/short equity analyst | `hf` | `signal-fleet` |
| Private credit | Asset-based lending | Baybridge Distribution | Asset-based lender | `abl` | `baybridge-distribution` |
| Private credit | Core | ForgeLine Components | Direct lender | `credit` | `forgeline` |
| Private credit | Core | HarborPoint Software | Incumbent lender | `credit` | `harborpoint` |
| Private credit | Core | Summit Elevator Services | Lender | `credit` | `summit-lender` |
| Private credit | Distressed | Ironwood Freight | Distressed debt analyst | `distressed` | `ironwood-freight` |
| Private credit | Infrastructure | Sunfield Solar | Project finance lender | `infra` | `sunfield-solar` |
| Private credit | Structured credit | Lakeside Auto Receivables | Structured credit analyst | `structured` | `lakeside-auto` |
| Private equity | Core | Atlas Packaging | Buyout investor | `lbo` | `atlas-packaging` |
| Private equity | Core | Meadow Dental Partners | Buyout investor | `lbo` | `meadow-dental` |
| Private equity | Core | Summit Elevator Services | Buyout investor | `lbo` | `summit-sponsor` |
| Real estate | Core | Linden Court | Acquisitions investor | `re` | `linden-court` |
| Real estate | Core | Pier 8 Logistics | Real estate equity investor | `re` | `pier8-logistics` |
| Real estate | Core | Union Square Offices | Joint-venture LP | `re` | `union-square` |
| Real estate | Real estate credit | Pier 8 Bridge Loan | Bridge loan underwriter | `recredit` | `pier8-bridge` |
| Secondaries | Core | Cedar Fund IV | Secondary buyer | `secondaries` | `cedar-fund-iv` |
| Secondaries | Core | Meridian Portfolio | Secondary buyer | `secondaries` | `meridian-portfolio` |
| Secondaries | Core | Summit Continuation Fund | Existing LP (sell or roll) | `secondaries` | `summit-continuation` |
| Secondaries | Fund commitments | Cedar Fund V | Endowment investment analyst | `fund` | `cedar-fund-v` |
| Venture capital | Core | Cobalt Health | Series A investor | `vc` | `cobalt-health` |
| Venture capital | Core | LoomWorks | Growth investor | `vc` | `loomworks` |
| Venture capital | Core | Patchbay | Seed investor | `vc` | `patchbay-seed` |
| Venture capital | Growth equity | Beacon Analytics | Growth equity associate | `growth` | `beacon-analytics` |
| Venture capital | Venture debt | Patchbay Runway Extension | Venture debt underwriter | `vdebt` | `patchbay-debt` |

Linked cases share one set of facts and never show a later outcome to an earlier seat. The linked groups are:
- Summit Elevator: lender, sponsor and continuation fund.
- Cedar: Fund IV secondary and the Fund V commitment.
- Patchbay: the seed round, then the runway extension.
- Pier 8: the equity bid and the bridge loan, which share Harbor Freight's notice.

## How adjustments, scenarios and grading work

- **Adjusted input:** each case has one. Its value is `adjustmentBase.reported` plus every adjustment the student accepts. The default is "accept", which gives the seller's view. Fixtures therefore `set` the corrected value explicitly.
- **Scenarios:** each one is base inputs, then the student's adjustments and edits, then the scenario's overrides. The event scenario adds the event's `changes`, which set the true value of the adjusted input, so a student can't pass the stress by keeping the seller's number.
- **Grading:** terms are graded by `mandateGrader` against the case's mandate tests under the event stress. A pass or decline earns full credit only when the stress genuinely fails.
- **Checkpoints:** numeric answers are graded against key values with tolerances and named mistakes. Text answers are self-assessed against a rubric.

## Adding a case

1. **Calibrate.** Run the engine in a scratch script and pick terms so that the seller's proposal fails the stress and a defensible structure passes.
2. **Write the files.** Create `cases/<id>.ts` and `keys/<id>.ts`, then add both to their `index.ts`.
3. **Check every fixture.** Each one must be checked against the engine (`check: { scenario, metric, set?, tol }`).
4. **Add an independent model.** Append one to `scripts/lab-independent-check.py`. It must not import or call the engines.
5. **Run the checks:**
   - `npm run test:lab` (engine unit tests plus case validation; also runs on `prebuild`)
   - `python3 scripts/lab-independent-check.py`
   - `npx playwright test tests/lab-cases.spec.ts -g "<Title>" --trace off`

## Deal rooms (multiplayer)

Students open a room from any case page ("Play with classmates") and share a 6-character code or invite link (`/lab/join/<code>`). Four kinds:

| Kind | Max | How it works |
|---|---|---|
| Deal team | 4 | One shared attempt owned by the host. Members' saves are three-way merged (`src/lib/lab/merge.ts`): different fields both survive; on the same field the latest save wins. On submit every member gets a submitted copy, so scores and skill progress count for each of them. |
| Head-to-head | 4 | Same case, separate attempts. Others' terms stay hidden until you freeze your own; scores stay hidden until you submit. |
| Syndicate | 4 | Different seats on one company (Summit, Pier 8, Cedar, Patchbay groups in `DEAL_GROUPS`). Each seat has its own attempt; the board shows decisions and terms as they freeze. Linked-outcome rules still apply per seat. |
| Negotiation | 2 | The seat's "Propose" goes to a classmate playing the counterparty instead of the scripted negotiator. The counterparty sees private limits, a limit check on each offer, and replies Accept / Counter / Reject. They are scored out of 100: limits held (40), deal closed (30), ground kept (30). The seat's grading still runs on the case key. |

Sync is polling every 3 seconds (no websockets, works on Vercel). Room access is membership-checked on every API call; answer keys and unrevealed events stay server-side as before.

Files: `src/lib/lab/rooms.ts` (pure rules and scoring), `src/lib/lab/rooms-server.ts`, `src/app/api/lab/rooms/*`, `src/app/lab/room/[id]`, `src/app/lab/join/[code]`, `src/components/lab/room/*`. Migration: `20261215120000_lab_rooms`.

## Seller decks (CIM/CIP)

Every case ships with the seller's pitch deck (17–20 pages, written in the seller's voice). The deck makes the case's misleading claim up front; the facts that contradict it sit in a footnote, KPI definition or appendix exhibit.

- **Files.** `content/cip/<case id>.pdf` and `content/cip/<case id>.json` (page titles and the pressable elements, with boxes as page fractions). They're served only through `/api/lab/cip/[caseId]` and `/api/lab/cip/[caseId]/pdf`, behind sign-in and the Lab flag, and only for known case ids. `next.config.ts` traces `content/cip` into those routes.
- **Answer data** lives in `src/lib/lab/keys/cip.json` (server-only, read through `keys/cip.ts`): where the deck tells on itself (page and box per anchor), red herrings, and the data-room document behind each diligence request. The layout JSON never carries it.
- **Viewer** (`components/lab/runner/cip-deck.tsx`, pdf.js): opened from the brief or the "Seller deck" button in the header. Students press tiles, rows, footnotes and definitions, flag them, or draw a box to flag any passage (up to 15 flags, each at most 8% of the page). Contents entries jump pages.
- **Data room.** Each index row maps to an existing diligence request. Requesting it from the deck or from "Ask management" is the same action (it counts toward interview mode's three questions) and releases the document text with the management reply.
- **Debrief.** `scoreFlags` (pure, `lib/lab/cip.ts`) counts an evidence anchor as found when a flag on that page overlaps its box. It's shown as "x of y found" with the red herrings and an answer overlay on the deck. It's feedback only and doesn't change the 100-point score.
- **Team rooms.** Flags are stored in `state.deckFlags` and merge as a set keyed by flag id.
- **Re-importing** a new deck bundle: measure evidence boxes with pdfplumber (`page.search(anchor)`, write `{caseId: [{anchor, page, bbox}]}`), then run `npx tsx scripts/import-cip.ts <deck dir> <evidence-bbox.json>`.

## Excel model (download and re-upload)

The Model step has **Download Excel** and **Upload Excel** buttons (`components/lab/runner/excel-sync.tsx`, route `/api/lab/attempts/[id]/workbook`, builder and parser in `lib/lab/workbook.ts`, exceljs).

- **Workbook.** Sheets: Cover (with the formatting legend), Assumptions (terms once in Base and linked across; operating assumptions for Base, Downside, Upside and Custom; Seller case for reference), Adjustments (the bridge with Accept/Challenge dropdowns and live formulas), Summary (metrics and mandate tests by scenario), and one sheet per case with the schedule. Arial; blue = hard-coded input, green = link to another sheet, black = calculation, grey italic = reference; shaded cells are the editable assumptions, with range validation. A very hidden `_meta` sheet holds the template id, version, case, attempt and column map, and a hidden `key` column on Assumptions and Adjustments maps rows to inputs.
- **Outputs** are values from the Lab engine at export. Excel recalculates the bridge and the links; the model itself recalculates when the file is uploaded.
- **Upload.** The file is parsed on the server (5 MB max). Only typed numbers in input cells, the bridge decisions and notes, and the Custom link flag are read; formulas are never evaluated (a formula cell means "linked"). Out-of-range or non-numeric cells are skipped with a warning. Frozen terms are ignored, and a locked Downside is neither exported nor read. The server returns a patch and a list of changes; the student reviews it and applies it, and it then saves like any other edit (so team rooms merge it). Files from other cases, older templates or other workbooks are refused. Any copy of the same case's template can be uploaded, for example one a teammate edited on OneDrive.

## Tests

- `scripts/test-lab-engines.ts`: 180 engine assertions.
- `scripts/validate-lab-cases.ts`: schema, references and every fixture reproduced by the engines (215).
- `scripts/lab-independent-check.py`: independent Python re-implementations of each case's key numbers.
- `tests/lab-cases.spec.ts`: one browser journey per case, from brief to debrief, plus the library filters.
- `tests/lab-summit.spec.ts`: the detailed Summit lender journey.
- `scripts/test-lab-rooms.ts`: team merge, room codes and counterparty scoring (hand-worked values).
- `scripts/test-lab-cip.ts`: flag scoring, flag merge, and per-case deck integrity (files present, data-room rows map to requests, every evidence box reachable, no answer fields in layouts).
- `scripts/test-lab-workbook.ts`: every case exports and re-imports with no changes; user-style edits (Base input, term, bridge decision, Custom unlink, text, out of range, frozen terms, locked Downside, wrong case, foreign file).
- `tests/lab-workbook.spec.ts`: download, edit with exceljs, upload, review the changes, apply, then re-download and check that the edits carried over.
- `tests/lab-cip.spec.ts`: deck auth, rendering, contents links, element and drawn flags, data-room request, reload.
- `tests/lab-rooms.spec.ts`: two browser contexts, two students: team sync and chat, a human negotiation with a counter, head-to-head join. Needs the second seeded user (`peer@prospect.test`).
