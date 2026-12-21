import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkFencedExamples, checkRelativeLinks } from '../scripts/check-docs.mjs';

const temporaryDirectories: string[] = [];

function tempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'splitstream-docs-test-'));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('documentation checks', () => {
  it('checks relative inline and reference links but ignores code and external links', () => {
    const root = tempDirectory();
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'docs', 'present.md'), '# Present\n');
    writeFileSync(
      join(root, 'README.md'),
      [
        '[valid](docs/present.md#present)',
        '[external](https://example.com/)',
        '[missing](docs/missing.md)',
        '[reference]: docs/also-missing.md',
        '```md',
        '[code sample](not-a-real-file.md)',
        '```',
      ].join('\n'),
    );

    expect(checkRelativeLinks(root)).toEqual([
      "README.md:3: broken relative link 'docs/missing.md'",
      "README.md:4: broken relative link 'docs/also-missing.md'",
    ]);
  });

  it('parses fenced JSON and YAML examples and reports invalid examples', () => {
    const root = tempDirectory();
    writeFileSync(
      join(root, 'README.md'),
      [
        '```json',
        '{"valid": true}',
        '```',
        '~~~yaml',
        'valid: true',
        '~~~',
        '```json',
        '{"invalid": }',
        '```',
        '```yml',
        'invalid: [',
        '```',
        '```typescript',
        'not parsed as YAML: [',
        '```',
        '~~~json',
        '{"stillOpen": true}',
      ].join('\n'),
    );

    const errors = checkFencedExamples(root);
    expect(errors).toHaveLength(3);
    expect(errors[0]).toContain('README.md:7: invalid JSON example');
    expect(errors[1]).toContain('README.md:10: invalid YAML example');
    expect(errors[2]).toBe('README.md:16: unclosed JSON fenced example');
  });
});

describe('cycle 0 manifest backfill docs (#99)', () => {
  const guide = readFileSync('docs/cycle-0-manifest-backfill.md', 'utf8');
  const summary = readFileSync('docs/SUMMARY.md', 'utf8');
  const maintainers = readFileSync('docs/for-maintainers.md', 'utf8');

  it('is linked from the docs table of contents and maintainer guide', () => {
    expect(summary).toContain('./cycle-0-manifest-backfill.md');
    expect(maintainers).toContain('./cycle-0-manifest-backfill.md');
  });

  it('documents the manual cycle 0 close and artifact backfill steps', () => {
    for (const token of [
      'cycle_id',
      'since',
      'dry_run',
      'commit_manifest',
      'manifests/cycle-0.dry-run.json',
      'manifests/cycle-0.json',
      'cycle-0-manifest',
      'npm run verify:manifest -- 0',
      'npm run verify:manifest -- manifests/cycle-0.json',
      'get_cycle_info(0)',
      'post_cycle_root',
    ]) {
      expect(guide).toContain(token);
    }
    expect(guide).toMatch(/never post cycle 0 again/i);
    expect(guide).toMatch(/90 days/);
  });
});
