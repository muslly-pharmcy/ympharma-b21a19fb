# SheetJS / OSV / Hono evidence — 2026-12-23 (Yemen)

**Scope:** read-only dependency triage for candidate PR [188](https://github.com/muslly-pharmcy/ympharma-b21a19fb/pull/188), head `cb7db5b7da245bed79dfa480411a98db0df4da36`. No repository edits, scanner suppression, database writes, or publication.

## Scan result and package provenance

[OSV CI #51189756866 job](https://github.com/muslly-pharmcy/ympharma-b21a19fb/actions/runs/51189756866/job/158105501973) ran successfully but its reporter failed due to 12 vulnerability matches: six domutils, one Hono, five xlsx. The latter package was reported with **the URL in the version column**, not numeric `0.20.3`.

- Actual manifest and lock select [the official SheetJS CDN tarball](https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz). [SheetJS NodeJS documentation](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/) identifies this URL as version 0.20.3 and CDN as authoritative; npm registry stopped at 0.18.5.
- Download in disposable temporary file, independently SHA512 hashed. Exact base64 digest matched `bun.lock` integrity: `sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==`.
- Manifest inside downloaded tarball: `{"name":"xlsx","version":"0.20.3","license":"Apache-2.0"}`. Installed `node_modules/xlsx/package.json` and runtime `require('xlsx').version` confirmed 0.20.3. Downloaded `package/xlsx.js` and installed `node_modules/xlsx/xlsx.js` both SHA256 `fd159f1e2d694e12cd0709c1ec1b63c6e1f045d2c4ce857a346f9b965798cbfa`.
- Reproduction (official CDN public artifact; no private inputs): `curl -fLsS --max-time 20 URL -o temp.tgz`; `openssl dgst -sha512 -binary temp.tgz | base64 -w0`; `tar -xOf temp.tgz package/package.json`; `tar -xOf temp.tgz package/xlsx.js | sha256sum`. Compare lock and installed bytes. Temp archive removed afterward.

## Five SheetJS matches

| Official advisory | CVE | Affected | First remediation | Inference for hash-verified CDN 0.20.3 |
|---|---|---|---|---|
| [GHSA-3x9f-74h4-2fqr](https://github.com/advisories/GHSA-3x9f-74h4-2fqr) | 2021-32012 | <0.17.0 | 0.17.0 | Outside affected range |
| [GHSA-8vcr-vxm8-293m](https://github.com/advisories/GHSA-8vcr-vxm8-293m) | 2021-32013 | <0.17.0 | 0.17.0 | Outside affected range |
| [GHSA-g973-978j-2c3p](https://github.com/advisories/GHSA-g973-978j-2c3p) | 2021-32014 | <0.17.0 | 0.17.0 | Outside affected range |
| [GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) | 2023-30533 | <0.19.3 | 0.19.3 on vendor CDN (not npm) | Outside affected range; npm-scoped machine-readable range still open |
| [GHSA-5pgg-2g8v-p4x9](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9) | 2024-22363 | <0.20.2 | 0.20.2 on vendor CDN (not npm) | Outside affected range; npm-scoped machine-readable range still open |

This is advisory/provenance verification, not a claim all XLSX processing is vulnerability-free or that CVEs were independently exploited.

## OSV exact version query

```
curl -fSs https://api.osv.dev/v1/query -H 'Content-Type: application/json' \
  --data '{"version":"0.20.3","package":{"name":"xlsx","ecosystem":"npm"}}'
```

The actual returned vulnerability IDs were **GHSA-4r6h-8v6p-xvw6** and **GHSA-5pgg-2g8v-p4x9**, not the three older DoS IDs. This distinguishes URL parsing mismatch from two upstream data-model mismatches. The raw [2023 OSV record](https://osv.dev/vulnerability/GHSA-4r6h-8v6p-xvw6) and [2024 OSV record](https://osv.dev/vulnerability/GHSA-5pgg-2g8v-p4x9) show only a SEMVER `introduced:0` event, with no fixed event, because npm itself has no published patched release. Each stores the finite upper boundary under `last_known_affected_version_range` (`< 0.19.3` and `< 0.20.2` respectively). Both descriptions expressly state the patched CDN release. Therefore semver normalization alone makes the three obvious URL mismatches disappear but still returns two npm advisories; that is **not** evidence that the vendor CDN package is vulnerable to these particular CVEs.

## Current scanner release and recommendation

Current repo workflow uses `google/osv-scanner-action` v2.6.0. Official [OSV scanner v2.7.0 release](https://github.com/google/osv-scanner/releases/tag/v2.7.0) added a Bun URL-based extraction correction (see [osv-scalibr #2444](https://github.com/google/osv-scalibr/pull/2444) and [#2443](https://github.com/google/osv-scalibr/pull/2443)). Current official [scanner releases](https://github.com/google/osv-scanner/releases) show v2.8.1; [official reusable action releases](https://github.com/google/osv-scanner-action/releases) show v2.8.0. **Caveat:** #2444 deliberately avoids assigning a version/commit to URL dependencies. Thus upgrading the action may eliminate the bogus URL matches by omitting an unresolved package, rather than actually validating its installed version. Do not count an omitted xlsx as passed. Updated scanner execution has not been tested in this workstream.

Recommended: (1) retain the exact official CDN package and locked hash; never downgrade to npm 0.18.5; (2) upgrade scanner through reviewed pinned release separately, check scan inventory for package coverage; (3) ensure exact version extraction with independent hash/provenance validation and version-aware assessment; keep scanner fail-closed until all issues are managed. Use a narrowly scoped, time-limited security-reviewed advisory exception only if warranted and approved, never whole-package suppression or hiding unknown findings. Existing repository history (`docs/security/DEPENDENCY-REMEDIATION-2026-10-10.md`) had five temporary exceptions; current `osv-scanner.toml` intentionally removed them once expired 2026-11-10. No change made.

## Hono

[GHSA-fchq-xxfc-3c5m / CVE-2026-154431](https://github.com/advisories/GHSA-fchq-xxfc-3c5m), **low CVSS 3.7**, affects `hono <4.13.26` with AWS Lambda adapter host/path handling. Fixed at 4.13.26. Candidate pinned installed 4.13.16 at scan. No AWS Lambda adapter references found under project `src`, `package.json`, or workflows; applicability to deployed Node/Worker routing is unproven. Upgrade to fixed patch with lock, full tests/build and new scan; don't claim exploit or dismiss alert solely on reachability.
