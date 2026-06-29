# Demo

```bash
node bin/provenance-doctor.js examples/good --profile strict
node bin/provenance-doctor.js examples/bad --fail-on-error
node bin/provenance-doctor.js examples/good --format markdown
```

Use it in CI to catch repositories that publish release assets without explaining build provenance, attestations, signatures, checksums, or verification commands.
