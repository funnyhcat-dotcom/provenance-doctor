# provenance-doctor

[![CI](https://github.com/funnyhcat-dotcom/provenance-doctor/actions/workflows/ci.yml/badge.svg)](https://github.com/funnyhcat-dotcom/provenance-doctor/actions/workflows/ci.yml)
[![runtime](https://img.shields.io/badge/runtime-node%2018%2B-brightgreen)](https://nodejs.org/)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

`provenance-doctor` is a zero-dependency CLI that audits whether a repository explains where its release artifacts came from and how users can verify them.

It checks for trust signals that make open-source releases feel professional:

- build provenance and attestation documentation
- GitHub Actions evidence for provenance or signing
- OIDC `id-token: write` / keyless signing readiness
- SLSA, in-toto, Sigstore, cosign, or GitHub attestation references
- user-facing verification commands
- checksums / digest guidance
- trusted publishing or package provenance notes
- reproducible build or build-from-source notes
- SBOM linkage
- artifact retention, immutability, or protected release controls
- placeholder text and accidental secret-like values

## Quick start

```bash
npx provenance-doctor . --profile strict --fail-on-warning
```

Or from source:

```bash
npm install
npm run check
node bin/provenance-doctor.js examples/good --profile strict
```

## CLI

```text
provenance-doctor <repo-dir> [options]

Options:
  --profile <basic|strict>       Audit profile (default: basic)
  --format <text|json|markdown>  Output format (default: text)
  --fail-on-error                Exit non-zero when errors are found
  --fail-on-warning              Exit non-zero on warnings or errors
```

## Why people use it

Users increasingly want to know that a release asset was built by the project, from the expected source, in a controlled workflow. This tool gives maintainers a fast check for the documentation and workflow signals that prove it.

## Exit codes

- `0`: audit completed and passed selected failure mode
- `1`: audit completed but failed `--fail-on-error` or `--fail-on-warning`
- `2`: invalid CLI usage or unreadable directory
