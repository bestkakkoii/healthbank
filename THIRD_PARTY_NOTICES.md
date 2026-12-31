# Third-party notices

Copyright (c) 2026 bestkakkoii llc. for the Healthbank application. Third-party works retain their own copyrights and licenses.

## Runtime components

Go standard library/runtime license and patents are under `licenses/go/`. React, React DOM and Scheduler use the React MIT license under `licenses/react/` and within the vendored npm archives. Their upstream source is https://github.com/facebook/react/tree/599f5cd016e136d27f191af4312be13d20284397.

The Go runtime dependencies below are unmodified. Complete license texts are bundled at the listed locations. Source is available at each named module repository and the exact versions recorded in `go.mod`, `go.sum` and `dependencies.lock.json`.

| Module | Version | License files |
| --- | --- | --- |
| filippo.io/edwards25519 | v1.2.0 | `licenses/filippo.io__edwards25519/LICENSE` |
| github.com/dustin/go-humanize | v1.1.1-0.20261211012931-40bf541cde25 | `licenses/github.com__dustin__go-humanize/LICENSE` |
| github.com/go-sql-driver/mysql | v1.11.1-0.20261225133049-ecd0b6f093c6 | `licenses/github.com__go-sql-driver__mysql/AUTHORS`, `licenses/github.com__go-sql-driver__mysql/LICENSE` |
| github.com/google/uuid | v1.6.1-0.20241114170450-2d3c2a9cc518 | `licenses/github.com__google__uuid/LICENSE` |
| github.com/remyoudompheng/bigfft | v0.0.0-20230129092748-24d4a6f8daec | `licenses/github.com__remyoudompheng__bigfft/LICENSE` |
| golang.org/x/net | v0.65.1-0.20261231003945-7da33bd95475 | `licenses/golang.org__x__net/LICENSE` |
| golang.org/x/sys | v0.51.1-0.20261222180422-cbc2f6131de5 | `licenses/golang.org__x__sys/LICENSE` |
| modernc.org/libc | v1.83.7-0.20261228171512-92092e1be85f | `licenses/modernc.org__libc/AUTHORS`, `licenses/modernc.org__libc/LICENSE-3RD-PARTY.md`, `licenses/modernc.org__libc/LICENSE` |
| modernc.org/mathutil | v1.7.1 | `licenses/modernc.org__mathutil/AUTHORS`, `licenses/modernc.org__mathutil/LICENSE` |
| modernc.org/memory | v1.13.2 | `licenses/modernc.org__memory/AUTHORS`, `licenses/modernc.org__memory/LICENSE-GO`, `licenses/modernc.org__memory/LICENSE-MMAP-GO`, `licenses/modernc.org__memory/LICENSE`, `licenses/modernc.org__memory/LICENSE-LOGO` |
| modernc.org/sqlite | v1.64.1-0.20261230205026-e9e33df6bb5c | `licenses/modernc.org__sqlite/AUTHORS`, `licenses/modernc.org__sqlite/LICENSE-3RD-PARTY.md`, `licenses/modernc.org__sqlite/LICENSE-SQLITE_VEC`, `licenses/modernc.org__sqlite/LICENSE-SQLITE`, `licenses/modernc.org__sqlite/LICENSE` |

The MySQL driver is licensed under MPL-2.0. Its unmodified covered source is available at https://github.com/go-sql-driver/mysql/tree/ecd0b6f093c6713588a52e27eae1216098146ed5. The application does not alter those covered files.

## Build-time types and tools

React type declarations are vendored from DefinitelyTyped at the pinned commit; only packaging metadata is normalized. Their MIT license is in `licenses/definitelytyped/`. `csstype` is a type-only dependency with its license in `licenses/csstype/`. TypeScript (Apache-2.0) and esbuild (MIT) compilers are downloaded/built during development and are not required or distributed as application runtime executables.

ESLint and @eslint/js are included as unmodified source npm archives under `web/vendor/`; their MIT license is also in `licenses/eslint/LICENSE`. React Hooks, typescript-eslint, globals and the supported TypeScript JavaScript API are development-only dependencies installed from the locked npm graph. Their own package distributions preserve their upstream licenses. Node.js, npm, govulncheck and Staticcheck are verified build/analysis tools downloaded by the bootstrap; they are not application runtime requirements or bundled executables. Staticcheck's unmodified MIT-licensed source is pinned to https://github.com/dominikh/go-tools/tree/54455593555daf6bfcf3c480faaada7de3145357. See `web/dependency-audit.json` for every resolved frontend dependency and its upstream constraints.

## Browser and PDF verification tools

Playwright and playwright-core **1.66.1** are unmodified Apache-2.0 test-only npm
packages from https://github.com/microsoft/playwright/tree/4222ebe7f99e30789ee65f29b14ac9f29f7ff9bd.
Their locked package distributions include their upstream license and notices.
The matching Chromium Headless Shell is downloaded from Google's official Chrome
for Testing distribution; the archive's upstream notices remain in the isolated
test installation. No browser executable is included in a Healthbank deployment.

The synthetic browser test uses **Noto Sans CJK TC Regular**, from
https://github.com/notofonts/noto-cjk/tree/f8d157532fbfaeda587e826d4cd5b21a49186f7c,
under the **SIL Open Font License 1.1**. Setup downloads and separately verifies the
original font and its unmodified license into `.tools/browser-acceptance/fonts/`.
It does not add a font download or remote font requirement to the application.
The checksums and exact sources are in `web/tests/browser/toolchain.json`.

Poppler's `pdftotext` and `pdfinfo` are CI/system command-line tools used to verify
generated synthetic PDFs. They retain their system-package licenses and are not
linked into or bundled with the application. Browser verification files, fonts,
caches and synthetic evidence are excluded from the executable/source archives
except for the first-party test scripts and their source metadata.

Medical reference citations are attribution and provenance, not an assertion that guideline organizations endorse this software. See `docs/clinical-reference.zh-TW.md`.

## Public terminology data

The catalog's procedure-name references use selected factual Chinese/English entries
from **衛生福利部中央健康保險署，2026，醫療服務給付項目及支付標準（CSV）**,
dataset [174450](https://data.gov.tw/dataset/174450), snapshot retrieved 2026-10-28.
This open data is released under the **Open Government Data License, version 1.0**;
reuse is subject to that license's terms and attribution requirements:
https://data.gov.tw/license. The public snapshot SHA-256 is
`92665007200afc24946e7f80b39e2e38470b8976ecf5c23b0cc0af86d8aa9342`.

Healthbank's display glossary selects and explains names with additional primary
hospital, professional-body and manufacturer references recorded in the catalog.
Editorial translations and uncertainty notes are identified separately from literal
official procedure labels. These references neither establish clinical equivalence
nor imply endorsement. No official application bundle, personal account response or
patient record is redistributed as MIT-licensed project material.
