# Changelog

## Unreleased

## v1.0.3-rc.12 — 2026-12-31 (Asia/Taipei)

- 改用白話說明檢查結果，總覽優先顯示需要留意的項目。可在畫面上方或設定中選擇標準、大、特大三種字體，這部裝置會記住選擇。

- Show summary cards before query details on Overview and move phone exports below the cards. Keep advanced acquisition below record browsing, with progress visible until the plan ends. Stack the sidebar copyright and version at large reading sizes.

- Load labs after sign-in and the medicine list when Records opens. Space requests at least 300 ms apart and show the expected wait for full acquisition.
- Keep the previous report until the new result is confirmed. Reduce session changes when tabs open together or local servers share a host.
- Preview exported settings before restoring them. Show a retry notice when a download cannot be created.
- Show welcome content while the app loads, leave more room for content in landscape and let Escape close print preview from inside the frame.

- Split the embedded interface into hashed modules, preload static dependencies and negotiate Brotli or gzip. The service worker caches the static shell for repeat launches and leaves medical requests on the network.
- Restyle the interface in `web/src/design.css` (`@layer skin`): one inset paper sheet on a tinted ground, hairlines instead of shadows, a single accent, tabular figures and `light-dark()`/`oklch` tokens. The navigation rail follows the reading size, long baseline lists defer off-screen painting, and view changes use view transitions.
- Add an installable manifest, home-screen icons, a sign-in call to action on the welcome page, a visible sync status and an in-app update prompt.
- Build and test on Windows: split the config file lock by platform, fix the SQLite path for drive letters and skip the POSIX mode assertion there.

## v1.0.3-rc.11 — 2026-10-28 (Asia/Taipei)

- Map the complete observed public source inventory, including all 78 supported source categories, into explicit list/detail, date-range, device-day, original-file and preparation contracts. Keep excluded identity administration, source mutations and presentation-only routes visible in the audit; a mapped route is not a claim of available lifetime records for every account.
- Add a full-acquisition workflow with explicit maximum available range, bounded nested detail retrieval, partial-success and retry states, separate file-generation consent, streamed original-file ZIPs, immutable dataset/attachment bindings and SHA-256 receipts. Do not turn unknown generation correlation, capped responses or missing fields into completed acquisition.
- Restore validated original-file ZIPs and date-batch collections without losing exact duplicates, raw precision, individual source ranges or file bytes. Reject mixed archives and bound the combined catalog, report and retained-attachment category union before import or export.
- Add independently consented, per-user IndexedDB health caches. Reopening a verified user's saved workspace does not automatically fetch all history. Refresh removes the old payload before acquisition; per-user/all-user clearing and epoch/revision checks reject late reads and writes across tabs. Store validated UTF-8 bytes for WebKit compatibility while retaining legacy Blob reads. This does not promise physical erasure of browser/OS backups.
- Make the mobile comparison date column sticky as requested. Preserve bilingual search and readable wrapping at 200% application text size, original units/flags, source names, raw check/visit/upload dates, independent detail providers and data origins.
- Add sourced Chinese/English terminology for 80 built-in laboratory definitions, 128 exact-name glossary entries, 78 source-category labels and 42 field terms. Preserve source terminology separately from identified editorial English; broad billing codes do not identify an analyte, drug ingredient or diagnosis by themselves.
- Carry each applied grading basis and its unverified applicability conditions through screen views, CSV, SVG and complete data-generated print reports. Bind CKD-EPI confirmation to the selected raw observation. Preserve all numerical formula coefficients and thresholds, original measured LDL, independent alerts and same-sampling/unit/method requirements; retain high-TG method warnings for verified unit aliases.
- Reject ambiguous home-care availability, preserve repeated source parents and independent detail context, release retired login data, and recheck subject revocation before publishing fetched reports. Align Nginx's accepted body size and in-memory buffer with the application's 34 MiB acquisition-plan envelope.
- Extend the actual compiled-application acceptance gate to checksum-pinned Linux Chromium, Firefox and WebKit. Test cache races, restoration, acquisition, bilingual mobile layouts, record-bound confirmation and qualified exports across engines; actual PDF generation/text/page inspection remains Chromium-specific.
- Reconcile repository documentation, dependency/license provenance, per-file review evidence, release allowlists and downloadable package links. Linux executables remain at the archive root; server data, identity keys, credentials and real health records remain excluded.

Publication, exact final gate results and real-account/physical-device limits are recorded in `docs/verification.zh-TW.md`. This entry alone does not certify that an artifact has been published or that all real-account pages were acquired.

## v1.0.3-rc.10 — 2026-10-28 (Asia/Taipei)

- Generate standalone escaped print/PDF documents from the full acquired dataset, with explicit sharing scopes, raw-record or lossless date-matrix layouts, repeated headers and indexed interpretation notes. Excluded categories and global medical warnings cannot leak into selected shares. The product uses the browser print dialog and requires no server-side PDF runtime.
- Retain timeline filter/page/scroll/focus context, provide both pagination controls, explicit date-to-trend navigation and a single keyboard entry into dense charts. Show truthful import and source-count status and explicit export scope.
- Export `healthbank.dataset.v2` with source semantic metadata, application/connector/catalog/evidence provenance; retain strict v1 import. Compare source-aware multisets locally, preserve duplicate counts and identify parent/attachment relationship differences without inferring official deletions or corrected-event identity.
- Add explicit annual/monthly acquisition batches for date-search sources and selected labs. Preserve partial successes/resume, require saved-file acknowledgment before advancing, retain only current raw data plus prior summaries, and never mix failed next-period retrieval with previous-period labs.
- Preserve source field codes, date roles, origin and contract identifiers; distinguish missing/null/empty known sections. Add a checked-in observed-contract registry and current-entry/chunk-map drift checker.
- Preserve case-sensitive unit meaning, isolate ambiguous legacy dynamic settings without disabling unrelated shared keys, qualify comparison inputs and version clinical evidence. Keep source LDL and all existing formula applicability boundaries.
- Isolate settings deletion by verified subject. Add schema-2 backup/key checks, explicit legacy restore/binding and retained unverified provenance; ordinary legacy upgrades remain available.
- Bound anonymous/session/request/connection admission, heavy work and retained source references; cancel queued requests and preserve prior reports on rejection. Add direct-loopback readiness and fixed privacy-safe diagnostic operations.
- Check the actual compiled application and extracted release executable with pinned test-only Chromium/CJK tools, actual downloads, cross-tab failure cases and rendered PDF verification. CI retains synthetic evidence only.

Publication, final gates and external acceptance boundaries are recorded separately in `docs/verification.zh-TW.md`; this entry alone does not certify a published artifact.

## v1.0.3-rc.9 — 2026-10-28 (Asia/Taipei)

- Independently audit the full login, acquisition, normalization, workspace, persistence and publication chain; retain the existing architecture and source-provider product boundary. Record reproduced defects, research, fuzz results and acceptance limits in `docs/deep-audit.zh-TW.md`.
- Reject ambiguous duplicate/case-alias JSON fields, invalid UTF-8 and isolated escaped surrogates before typed decoding. Require exact portable laboratory field names and string values; preserve valid Unicode and original source text.
- Bind stateful browser reads and laboratory responses to the exact session generation, including consecutive imports in the same mode. Prevent delayed retired-cookie requests from overwriting a newer cookie; reconcile ambiguous login/logout/import failures without replaying mutations or retaining unverified old medical state.
- Cover cancellation through follow-up identity/catalog reads, unify CAPTCHA identity observation, retire late device-note file callbacks after clear/logout/consent changes, and restrict React render diagnostics to safe fixed codes.
- Keep long notifications within the available content viewport at 200% font size, including desktop sidebar and compact landscape layouts.
- Preserve raw laboratory check/visit dates alongside normalized dates in details, CSV and portable JSON/XML. Rewrite live handles in standalone source exports as well as full datasets, and omit source actions and private selectors.
- Preserve verified screening/COVID fields and distinct source dates, enforce exercise detail success/row identity, reject empty clinical details before inheriting parent metadata, and bind source-provided original-file download IDs to fixed observed routes.
- Propagate official authentication expiry returned inside HTTP 200 document errors or PDF cleanup. Validate combined projection limits before replacing references; reject invalid ranges before any official token refresh. Keep unconfirmed temporary-file cleanup explicit.
- Require an independent same-period source count to equal the returned record count before reporting completeness. Preserve conflicting counts and all returned observations with a warning.
- Persist only canonical validated settings; validate discovered item bounds before SQL writes. Align settings snapshot output/input limits, JSON-safe revisions and portable timestamp capacity; reject ambiguous multipart imports atomically.
- Preserve exact personal interval strings and defer ordering/overlap validation to the rational server engine. Recheck primary clinical sources, catalog consistency and independent high-precision CKD-EPI vectors without expanding formulas, thresholds or treatment guidance.
- Add pinned Staticcheck with all analyses as a permanent CI/release gate, correct all first-party diagnostics without suppression, and refresh notices against the actual locked dependency sources.
- Require clean, fully tracked release inputs matching HEAD, reject special files and symlinks, bind commit/timestamp/tag identities, and verify exactly the selected version's three archives and SHA256SUMS before publication. Both Linux deployment archives remain flat and exclude data, credentials, identity keys and real reports.
- Real-account availability, physical iPhone/Safari, original-file internal validity and operator infrastructure remain separately stated acceptance boundaries; automated tests do not certify them.

## v1.0.3-rc.8 — 2026-10-28 (Asia/Taipei)

- Treat the official service as an authenticated data provider, with Healthbank's own medical-data workspace, unified laboratory/source timeline, full-text and source/date/institution filters, and explicit data-coverage states.
- Separate acquisition ranges from unsubmitted laboratory dates and display filters. Maximum-range retrieval acquires every selected list before all nested details, with progress, cancellation, resume, one bounded transient retry and preserved partial successes. Remove the old 24-detail batch ceiling.
- Add 38 fixed-contract provider categories covering electronic prescriptions/refills, self-paid drugs/materials, allergies, vaccinations, screenings, care programs, family-doctor follow-up, physiology/body/device measurements and existing self-entered records. Retain source-specific windows and never claim lifetime completeness without independent totals.
- Preserve precise source strings, duplicate rows, institutional versus self-entered provenance, separate date meanings and explicit parent/detail links. Do not merge unproven medication code systems or infer actual ingestion from prescribing/dispensing.
- Add imaging/pathology report text, ready JPEG groups, inpatient PDF/source-rendered discharge content, source-available prescription documents, official original archives and DICOM download. Original-file transfers are bounded, fixed-origin and memory/stream only; no medical file spooling or SQL persistence.
- Expose source-offered HTML/XML/JSON/PDF/JPEG/DICOM preparation as explicit CSRF-protected operations, separate from automatic retrieval. Consume preparation handles to prevent ambiguous automatic retries; preserve original archive bytes and do not store decryption passwords.
- Add complete UTF-8/BOM healthbank.dataset.v1 export/import for all fetched lists, details, coverage and explicitly retained attachments, independent of display filters. Validate source relationships, structure, sizes, filenames and attachment SHA-256 before restoration; archive handles cannot authorize live requests. Preserve unacquired detail/attachment states.
- Align portable laboratory export/import at 32 MiB while retaining the existing saved-page ZIP/HTML expansion bounds; validate the same limits before creating a dataset. Preserve large refill-field arrays and actual downloaded filenames/MIME types so exported archives can be restored without dropping source data.
- Keep existing exact laboratory comparison, original flags, high-TG formula boundaries, 200% font support, native password-manager flow, settings-only HMAC persistence and opt-in device notes. Imported archives remain separate unverified sessions.
- Update source-contract, application-API, privacy, roadmap, deployment-package and verification documentation. Both Linux archives retain flat root extraction, with no data directory, identity key, credentials or real reports.
- Public source and synthetic tests do not certify real-account availability/completeness, actual source-file generation, physical iPhone/Safari or operator infrastructure retention. Official arbitrary JSON/XML/PDF parsing and SDK admission are not claimed as implemented.

## v1.0.3-rc.7 — 2026-10-28 (Asia/Taipei)

- Fixed trend discontinuities when the first examination date has multiple source results; keep exact raw points, draw same-day ranges where appropriate, and allow a clearly labelled evenly-spaced examination-date view without treating it as true elapsed time.
- Improved JSON download interoperability using UTF-8 bytes/charset and optional UTF-8 BOM for editors; tested Chinese round-trip and versioned portable import.
- Fixed the import dialog rejecting its advertised Healthbank JSON/XML formats; original-source Unicode survives actual browser download and server reimport.
- Added strictly source-bound high-triglyceride handling: never apply Friedewald with TG ≥400 mg/dL, do not exceed the Sampson/NIH study range, keep the original laboratory LDL, and require explicit confirmation before eligible calculated values.
- Evaluate lipid applicability and nonnegative domains using exact source decimals; reject known/suspected Type III for Sampson. Corrected the NCKU creatinine source-method label to the published enzymatic method without changing reference intervals or CKD-EPI coefficients.
- Added read-only, session-scoped medical-category lists/details for medicines, chronic prescriptions, Western/Chinese/dental encounters, surgeries, and hospitalization. Drug-code prescription-duration plots preserve raw dates/counts and do not infer actual intake, adherence, treatment efficacy, or pharmacokinetic levels.
- Retain pharmacology classification, confirmed dispensing labels and separate inpatient/claim dates; reject invalid or expired detail references and unsupported detail categories. Session expiry clears supplementary browser data with the existing application session handler.
- Preserve same-day medication ranges and unknown-duration gaps, distinguish ROC/Gregorian dates, show full years, and make every source event reachable through pagination. Missing dates in ordinal chart mode do not create invalid SVG coordinates.
- Preserved original reports in transient memory and settings-only HMAC-linked SQL persistence. New data endpoints never store longitudinal medical records in SQL; no user-health fixtures enter releases.
- Updated only golang.org/x/net to verified official master v0.62.0, resolving GO-2026-6866 and GO-2026-6860; refreshed scans report no findings. Corrected existing compiler provenance without changing tool source revisions or unrelated dependencies.
- All application changes were committed in independent batches; temporary research, export, and patch workflows are excluded from the main branch. Linux deployment tarballs retain the flat root layout and reject private/temporary staging inputs; source archives include RELEASE_CANDIDATE.
- Official-account compatibility/completeness, real iPhone/Safari, and actual operator CDN/OS retention remain external acceptance requirements, not claimed as synthetic test successes.


## v1.0.3-rc.6 — 2026-10-27 (Asia/Taipei)

- Added verified-source age/sex scenario templates for nine analytes, instant table badges and trend-reference overlays; original institutional flags remain independent. Explicitly synchronize scenario settings after official authentication, never the optional birthday.
- Added opt-in device-local personal-use notes with export/import/delete and no daily reminders; no medical values or notes in the server settings database.
- Added same-domain multi-indicator charts, guarded pairwise non-HDL, readable before/after differences, and context-labelled CSV/print plus Healthbank-versioned portable JSON/XML. Third-party official formats are not assumed compatible.
- Added read-only supplementary official-category connectors based on public JS source and synthetic fixtures, preserving provenance and not claiming verified live account coverage.
- Added current operator disclosures, pseudonymous-settings deletion and session invalidation, stronger private/no-store policy, and documented external deployment privacy caveats.
- Linux binary archives unpack directly to `healthbank`, docs and metadata without an extra enclosing directory; existing `data/` remains untouched.
- Real official login and older-year completeness, actual operator legal validation, physical Safari, host retention audit and authentic portal subcategory fixtures require external acceptance.

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

## Historical development notes before v1.0.3-rc.6

These notes describe the intermediate implementation before rc.6. The released rc.6 entry and later versioned entries supersede these scope and persistence descriptions; this section is not an outstanding development checklist.

- Opt-in device-local multi-user login fields, per-user/all-user forgetting, and safe storage diagnostics; passwords remain in the browser manager/open form only.
- Read submitted form values so silent browser autofill is not lost; prevent stale identity/card pairing and keep credentials in the open form after a failed manual challenge.
- Add source-bound age/sex comparison for NCKU blood-creatinine and ALP templates and opt-in adult CKD-EPI 2021 estimates. No demographic persistence, original-result mutation or whole-table regrading.
- Strengthen API non-storage headers and generic proxy guidance; distinguish pseudonymous settings from medical observations and device-local storage.
- Generalize executable-first deployment documentation and align first-party MIT notices.
- Runtime inputs taken from the separately verified React/MySQL source snapshot; this is not a new full dependency-graph freshness audit.


## v1.0.3-rc.5 — 2026-10-27 (Asia/Taipei)

- Fixed historical queries being narrowed to the official initialization range. Explicit dates now reach the complete search unchanged; empty dates resolve to the application's conservative 1912-01-01 search floor through the current Asia/Taipei date.
- Made all-history retrieval the login default and an explicit toolbar action, with a separate required-date custom query. Submitted bounds and query mode remain visible; identity transitions clear stale date controls.
- Scoped official counts to their actual period. A default-period total is never presented as the history total; it is only a lower-bound guard when the requested range fully contains that default period.
- Preserved all complete-search rows, including pre-ROC114 history and identical observations. Kept local display pagination distinct from the full official search, and retained bounded, atomic report replacement on failures.
- Re-fetched the official public report/guide scripts, recorded their source hashes and clarified A/B-only availability metadata, all-source filtering and the absence of an independent search total. Actual authenticated history remains a deployment acceptance item.
- Moved custom date controls directly below their action toolbar for enlarged-text mobile use. Refreshed evergreen installation, contribution and security documentation; added a branded SVG, a clearly synthetic comparison screenshot and a source-backed product roadmap.
- Included linked documentation assets in executable archives and classified SemVer preview drafts as prereleases without changing Latest.

## v1.0.3-rc.4 — 2026-10-27 (Asia/Taipei)

This prerelease refreshes verified upstream sources and adds strict checks, substantive regressions and real MySQL verification. Authenticated live NHI retrieval and physical iOS/BaoTa acceptance remain outstanding.

- Updated the Go compiler, MySQL adapter and all linked Go runtime modules to verified upstream HEADs. Pinned current Node/npm, ESLint source, typed-lint alpha and React Hooks canary; inventoried every installed npm dependency and explicitly documented upstream compatibility limits.
- Added strict typed ESLint with zero-warning failure gates, current Hooks rules, stronger TypeScript checks and seven focused model tests. Corrected unsafe local preference parsing, asynchronous request ownership, stale session responses, optional-value handling and settings edit entry points.
- Fixed CSV formula-prefix handling while retaining valid negative numeric values. Replaced spread-based chart extrema with an iteration that handles the supported large report sizes without stack overflow.
- Corrected visible/accessibility label mismatches, generic ARIA misuse and interactive SVG semantics. Contained absolutely positioned screen-reader text within the comparison scroller so large mobile text cannot create whole-page horizontal overflow.
- Shared complete CAPTCHA image decoding and bounded image dimensions between production and diagnostics, rejecting truncated and oversized synthetic images before issuing a usable challenge.
- Exercised SQLite-to-MySQL-to-SQLite settings transfer, identity isolation, revisions and concurrent writes against an isolated official MySQL 26.10.0 server. Both full Go and full race runs passed 261 test/subtest events with zero skips.
- Hardened source-pinned bootstrap downloads and compiler-cache provenance. Added source/artifact integrity manifests and a release gate that rejects stale, changed or extra frontend files; nine isolated gate checks passed.
- Extended CI/release checks with ESLint, frontend model tests, known-vulnerability scans and a digest-pinned MySQL service. Documented the development Go standard-library scan limitation and incomplete live/browser/device acceptance separately.
- Added a two-part user/developer quality audit and retained bestkakkoii llc. copyright and single-executable BaoTa deployment.
- A credentialless rc.4 QA diagnostic retrieved and fully decoded an official 100×36 PNG on this run; the restricted web preview still encountered DNS_FAILED. Neither result proves authenticated retrieval or user-host availability.

## v1.0.3-rc.3 — 2026-10-27 (Asia/Taipei)

- Removed frozen date columns and annual labels in compact portrait and short-landscape layouts; all columns now scroll together. Kept readable compact dates and desktop freezing.
- Removed the reserved mobile date inset and made page-arrow distance follow the actual CSS state. Corrected the accessible scroller description.
- Refreshed the Go master source pin to 6c0b2c39e3cbaaf44061959a352bd6c7214bf621 after official upstream verification; other directly pinned sources are unchanged.

## v1.0.3-rc.2 — 2026-10-27 (Asia/Taipei)

This prerelease completes built-in settings visibility and researched warning profiles. Official CAPTCHA, authenticated login and complete live retrieval remain unverified.

- Exposed all 76 unique built-in measurement configurations before import, including source categories, named reference templates, units, aliases and independent alert explanations. No placeholder results or observed-item records are created.
- Added CK-MB activity, unspecified-context blood glucose, capillary postprandial glucose, D-dimer with unresolved FEU/DDU, homocysteine, intact PTH, vitamin B12 and a separate urine-protein qualitative source channel. Added the verified `Creatinine(健檢)` alias.
- Added unit-checked independent potassium, total-calcium, sodium, chloride, hemoglobin, hematocrit, platelet and WBC reminders from the explicitly named VGH notification policy. Extended existing low-glucose alerts to the two added blood-glucose contexts. Conditional age, specialty, outpatient and specimen-dependent thresholds remain inactive.
- Kept Trace/± findings unclassified pending original-method context instead of universally labelling them abnormal. Original flags remain visible.
- Kept method-dependent reference templates as visible previews; they do not silently replace missing original references or invent universal five-level danger cutoffs.
- Added per-item and confirmed reset-all actions that remove personal thresholds while preserving appearance, reading size, favorites and original report contents. Validated saves and portable settings now accept unobserved built-ins.
- Reconciled verified legacy dynamic aliases without losing conflicting personal settings. Persisted conflict state prevents a reset canonical value from being silently replaced by an older override.
- Normalized fullwidth comparison symbols while preserving original text, exact interval endpoints and the absence of invented chart points.
- Refreshed pinned Go and SQLite upstream snapshots and React declaration provenance, keeping remaining direct sources unchanged after verification.

## v1.0.3-rc.1 — 2026-10-27 (Asia/Taipei)

This prerelease adds actionable connection diagnostics. It is not a verified fix for official CAPTCHA or login availability.

- Added bounded per-request DNS/TCP/proxy/TLS/HTTP phase diagnostics to dependency errors and sanitized logs, without changing the official origin, TLS configuration, proxy selection, headers, retry behavior or authentication payload.
- Added `healthbank diagnose-nhi`, which runs the same document-to-CAPTCHA flow without opening a database or disturbing the running application. It validates the complete raster image and prints only safe connection facts; it never accepts credentials, solves CAPTCHA, logs in, or prints cookies, image bytes or challenge identifiers.
- Displayed the observed failure phase beside existing error and request codes.
- Corrected the empty-report welcome action for an already authenticated session to open the existing update controls rather than requesting another CAPTCHA.
- Reproduced `CONNECTION_RESET` through the deployed v1.0.2 web UI. The exact v1.0.2 executable was also started and exercised as a real web application in the preview environment, where outbound DNS failed. A separate approved public request completed its configured proxy/TLS path but received HTTP 503. These distinct results do not establish the deployed host's reset stage or prove a global outage.

## v1.0.2 — 2026-10-27 (Asia/Taipei)

- Added the Healthbank heart/pulse SVG favicon, a 16/32/48px ICO fallback and a 180px Apple touch icon; all icons are embedded in the Go executable.
- Added a visible horizontal slider and left/right buttons above the comparison table, synchronized with native scrolling and resizing. Desktop controls remain available while reading long tables; narrow and short layouts retain their normal page flow.
- Fitted trend charts to the available width on phones, including enlarged reading sizes. Dates and titles wrap or use fewer labels while every plottable observation keeps its original date and value; pointer selection resolves to the nearest visible point.
- Removed artificial comparison-row height and excess padding. Values and status badges share a wrapping line where possible, complete metadata remains visible, and touch targets stay usable.
- Narrowed the fixed date column on phones and short landscape layouts independently of enlarged text. Dates stack as year/month-day while complete accessible, desktop and printed labels remain available.
- Removed artificial chart-option height at enlarged reading sizes and contained the full-record table's hidden label within its local scroller, eliminating an additional whole-page horizontal overflow.
- Corrected project-owned copyright and company attribution to bestkakkoii llc. without changing persisted configuration identifiers.
- Replaced blanket upstream HTTP 502 responses with structured dependency errors and safe DNS/TLS/timeout/connection causes. Anonymous CAPTCHA refusals are no longer reported as expired logins; numeric upstream status and recognized codes remain available for diagnosis.
- Strengthened synthetic HTTPS tests to decode the CAPTCHA image and verify the exact login payload, matching challenge ID and cookie continuity. A bounded real CAPTCHA request from the build environment still received HTTP 503; live login is not claimed as verified.
- Exposed the effective official query interval and reported total beside the received count, with bounded expected/received diagnostics for incomplete responses. Replaced the arbitrary initial four-year query with the official default interval, while keeping explicit date selection and clearly limiting completeness claims to the returned interval.
- Strengthened the full-search fixture with an initial 50-row page and a separate 52-row complete response, preserving replacement semantics and exact effective query parameters.
- Added a bounded login-document bootstrap before the first CAPTCHA in each connector session, preserving document cookies through image retrieval and login. Document requests use HTML semantics without XHR or Authorization headers; failures do not silently continue or retry. This corrects a browser-sequence difference, not a proven cause of the observed HTTP 503.
- Used REA 6.8.0 for inert analysis of six saved public JavaScript bundles and recorded its partial-coverage limits alongside the direct source review.

## v1.0.1 — 2026-10-27 (Asia/Taipei)

- Changed the comparison table to inspection-date rows and laboratory-item columns, with a fixed date column and item headers.
- Kept every same-date observation in its corresponding cell, including original flags, units, institutions and detail access; missing results remain missing.
- Changed annual mode to group actual date rows by year without aggregating observations; continuous-date mode remains available.
- Added readable print column groups with repeated dates and headings for wide comparisons.
- Fixed clipped focus highlights, fixed-height controls, narrow mobile forms and short landscape navigation; added safe-area spacing and a relative base text size.
- Added 150% and 200% reading sizes, retaining earlier choices and synchronizing the same validated setting across devices.
- Documented the existing automatic CAPTCHA-image loading and an origin-local diagnostic for image requests hidden behind a proxy HTTP 502. This release does not claim to resolve an unverified deployment-to-NHI connection failure.

## v1.0.0 — 2026-10-27 (Asia/Taipei)

- Added the self-hosted Go application with embedded React/TypeScript frontend and automatic SQLite initialization.
- Added source-derived NHI manual-CAPTCHA login, complete-array laboratory search, isolated sessions and bounded upstream errors.
- Added in-memory saved-HTML/ZIP import, annual/date comparisons, exact-time SVG trends, personal baselines, source flags, CSV and print/PDF.
- Added dynamic settings keyed to verified pseudonymous identities, cross-device optimistic updates, MySQL adapter and portable migration.
- Added a versioned 72-definition clinical catalog with exact interval rules and explicit applicability limits.
- Added light/dark/system appearance, accessible large controls and adjustable reading size.
- Added Linux amd64/arm64 release packaging, source package, checksums, pinned dependencies, third-party notices and CI/draft-release workflows.

### Validation limits

Authenticated live NHI login, a real MySQL server, the user's BaoTa/Nginx installation and physical iOS Safari were not exercised in this build environment. Local protocol fixtures, application/store/parser/grading tests, compiled browser preview and Linux builds are documented separately.

主要部署目標：Debian 13（trixie）x64，使用 linux_amd64 靜態執行包。
