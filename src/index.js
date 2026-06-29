import fs from 'node:fs';
import path from 'node:path';

export function readIfExists(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}

export function walk(dir, limit = 700) {
  const out = [];
  const stack = [dir];
  while (stack.length && out.length < limit) {
    const current = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (['.git', 'node_modules', 'vendor', 'dist', 'build', '.next', 'coverage'].includes(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else out.push(full);
    }
  }
  return out;
}

function rel(root, file) { return path.relative(root, file).replaceAll(path.sep, '/'); }
function has(text, regex) { return regex.test(text); }
function hasFile(rels, regex) { return rels.some(f => regex.test(f)); }

export function auditProvenance(rootDir, options = {}) {
  const profile = options.profile || 'basic';
  const root = path.resolve(rootDir || '.');
  const errors = [];
  const warnings = [];
  const notes = [];

  if (!fs.existsSync(root)) {
    return { ok: false, profile, grade: 'F', score: 0, evidenceFiles: [], errors: ['Target directory does not exist.'], warnings, notes };
  }

  const files = walk(root);
  const rels = files.map(f => rel(root, f));
  const interesting = files.filter(f => /(^|\/)(readme|security|release|publish|package|workflow|ci|makefile|justfile|changelog)|\.(md|ya?ml|json|toml)$/i.test(rel(root, f)));
  const corpus = interesting.map(readIfExists).join('\n');
  const workflowCorpus = files.filter(f => /^\.github\/workflows\//.test(rel(root, f))).map(readIfExists).join('\n');
  const evidenceFiles = rels.filter(f => /(^|\/)(attestation|provenance|slsa|intoto|in-toto|signature|checksums)|\.(intoto\.jsonl|intoto|sig|asc|pem|sha256|sha512)$/i.test(f));

  const mentionsProvenance = has(corpus, /\b(provenance|attestation|slsa|in[- ]?toto|intoto|build origin|build metadata)\b/i);
  const hasWorkflow = /^\s*name:|on:|jobs:/m.test(workflowCorpus) && has(workflowCorpus, /\b(provenance|attestation|attest-build-provenance|slsa|cosign|sigstore|trusted publishing|id-token|npm publish)\b/i);
  const hasOidc = has(workflowCorpus, /id-token\s*:\s*write/i) || has(corpus, /\bOIDC\b|id-token: write/i);
  const hasAttestation = has(corpus, /\b(attestation|attest-build-provenance|attest-sbom|cosign attest|gh attestation|in[- ]?toto|intoto)\b/i) || hasFile(rels, /\.(intoto\.jsonl|intoto)$/i);
  const hasSlsa = has(corpus, /\bSLSA\b|slsa-framework|slsa-github-generator|slsa provenance/i);
  const hasSigning = has(corpus, /\b(cosign|sigstore|gpg|minisign|signature|signed|verify-blob|gpg --verify)\b/i) || hasFile(rels, /\.(sig|asc|pem)$/i);
  const hasVerify = has(corpus, /\b(verify|verification|cosign verify|gh attestation verify|gpg --verify|sha256sum -c|shasum -a 256)\b/i);
  const hasChecksums = has(corpus, /\b(checksum|sha256|sha512|digest)\b/i) || hasFile(rels, /\.(sha256|sha512)$/i);
  const hasTrustedPublish = has(corpus, /\b(trusted publishing|npm provenance|--provenance|pypi trusted publisher|rubygems trusted publishing|oidc publishing)\b/i);
  const hasRelease = has(corpus, /\b(release|gh release|upload-artifact|download-artifact|release asset|publish)\b/i);
  const hasRepro = has(corpus, /\b(reproducible|build from source|source archive|source code|pinned dependency|lockfile|immutable)\b/i);
  const hasSbom = has(corpus, /\b(sbom|spdx|cyclonedx|software bill of materials)\b/i);
  const hasSecretsWarning = has(corpus, /\b(secret|token|api[_-]?key|password)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{8,}/i);

  if (!mentionsProvenance) errors.push('No build provenance or attestation documentation found.');
  if (!hasWorkflow) warnings.push('No GitHub Actions workflow evidence for generating provenance, attestations, trusted publishing, or signatures.');
  if (!hasOidc) warnings.push('Missing OIDC/id-token: write guidance for keyless signing or trusted publishing.');
  if (!hasAttestation) errors.push('Missing attestation guidance or artifact such as GitHub attestations, in-toto, or cosign attest.');
  if (!hasSigning) warnings.push('Missing signing guidance such as cosign, Sigstore, GPG, or minisign.');
  if (!hasVerify) errors.push('Missing user-facing verification command for provenance or signatures.');
  if (!hasChecksums) warnings.push('Missing checksum/digest guidance for release assets.');
  if (!hasTrustedPublish) warnings.push('Missing trusted publishing / package provenance notes.');
  if (!hasRelease) warnings.push('Missing release process that publishes provenance evidence with artifacts.');
  if (!hasRepro) warnings.push('Missing reproducible build or build-from-source notes.');
  if (hasSecretsWarning) errors.push('Documentation or workflow appears to contain a secret-like value.');
  if (/provenance\s*[:\-]\s*(none|n\/a|na|no)\b/i.test(corpus)) errors.push('Provenance cannot be none/N/A for a trustworthy release process.');
  if (/todo|tbd|fixme|placeholder|coming soon|\?\?\?/i.test(corpus)) warnings.push('Documentation contains placeholder text.');

  if (profile === 'strict') {
    if (!hasSlsa) warnings.push('Strict profile expects SLSA level or SLSA provenance guidance.');
    if (!hasSbom) warnings.push('Strict profile expects SBOM linkage alongside provenance.');
    if (!/\b(pin|pinned|sha|digest|lockfile|permissions:|least privilege)\b/i.test(workflowCorpus + '\n' + corpus)) warnings.push('Strict profile expects pinned inputs or least-privilege workflow notes.');
    if (!/\b(artifact retention|retention-days|tamper|immutable|protected tag|environment protection)\b/i.test(corpus + '\n' + workflowCorpus)) warnings.push('Strict profile expects artifact retention, immutability, or protected release controls.');
  }

  const score = Math.max(0, Math.min(100, 100 - errors.length * 20 - warnings.length * 6));
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
  return { ok: errors.length === 0 && (!options.failOnWarning || warnings.length === 0), profile, grade, score, evidenceFiles, errors, warnings, notes };
}

export function formatReport(report, format = 'text') {
  if (format === 'json') return JSON.stringify(report, null, 2);
  if (format === 'markdown') return [
    '# Provenance Doctor Report', '',
    `**Grade:** ${report.grade} (${report.score}/100)`, '',
    '## Evidence files', ...(report.evidenceFiles.length ? report.evidenceFiles : ['None']).map(x => `- ${x}`), '',
    '## Errors', ...(report.errors.length ? report.errors : ['None']).map(x => `- ${x}`), '',
    '## Warnings', ...(report.warnings.length ? report.warnings : ['None']).map(x => `- ${x}`), '',
    '## Notes', ...(report.notes.length ? report.notes : ['None']).map(x => `- ${x}`)
  ].join('\n');
  return [
    `Provenance Doctor: ${report.errors.length ? 'needs work' : 'ok'}`,
    `Profile: ${report.profile}`,
    `Grade: ${report.grade}`,
    `Score: ${report.score}/100`,
    `Evidence files: ${report.evidenceFiles.length}`,
    ...report.evidenceFiles.map(x => `  • ${x}`),
    `Errors: ${report.errors.length}`,
    ...report.errors.map(x => `  ✖ ${x}`),
    `Warnings: ${report.warnings.length}`,
    ...report.warnings.map(x => `  ⚠ ${x}`),
    ...report.notes.map(x => `  ℹ ${x}`)
  ].join('\n');
}
