import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_VITEST_CONFIG,
  evaluateCoverageThresholds,
  loadVitestThresholds,
  mergeCoverageFiles,
  mergeCoveragePayloads,
  parseVitestThresholds,
  runCli
} from '../../scripts/check-merged-coverage.mjs'

function makeFileCoverage(filePath, { coveredStatements, totalStatements, coveredFunctions, totalFunctions, coveredBranches, totalBranches, all = false }) {
  const statementMap = {}
  const s = {}
  for (let i = 0; i < totalStatements; i += 1) {
    const line = i + 1
    statementMap[String(i)] = {
      start: { line, column: 0 },
      end: { line, column: 10 }
    }
    s[String(i)] = i < coveredStatements ? 1 : 0
  }

  const fnMap = {}
  const f = {}
  for (let i = 0; i < totalFunctions; i += 1) {
    const line = i + 1
    fnMap[String(i)] = {
      name: `fn_${i}`,
      decl: { start: { line, column: 0 }, end: { line, column: 10 } },
      loc: { start: { line, column: 0 }, end: { line, column: 20 } },
      line
    }
    f[String(i)] = i < coveredFunctions ? 1 : 0
  }

  const branchMap = {}
  const b = {}
  for (let i = 0; i < totalBranches; i += 1) {
    const line = i + 1
    branchMap[String(i)] = {
      loc: { start: { line, column: 0 }, end: { line, column: 15 } },
      type: 'if',
      locations: [
        { start: { line, column: 0 }, end: { line, column: 7 } },
        { start: { line, column: 8 }, end: { line, column: 15 } }
      ],
      line
    }
    b[String(i)] = [i < coveredBranches ? 1 : 0, i < coveredBranches ? 1 : 0]
  }

  return {
    path: filePath,
    statementMap,
    fnMap,
    branchMap,
    s,
    f,
    b,
    ...(all ? { all: true } : {})
  }
}

describe('check-merged-coverage', () => {
  const tempDirs = []

  afterEach(() => {
    process.exitCode = undefined
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('loads the exact coverage thresholds from vitest.config.ts', () => {
    expect(loadVitestThresholds(DEFAULT_VITEST_CONFIG)).toEqual({
      statements: 60,
      branches: 55,
      functions: 60,
      lines: 65
    })
  })

  it('throws when thresholds block or a required metric is missing', () => {
    expect(() => parseVitestThresholds('export default {}')).toThrow(/thresholds block/)
    expect(() => parseVitestThresholds('thresholds: { statements: 60, branches: 55, lines: 65 }')).toThrow(/functions/)
  })

  it('merges sharded coverage payloads including uncovered all=true entries', () => {
    const shard1 = {
      '/app/a.ts': makeFileCoverage('/app/a.ts', {
        coveredStatements: 10,
        totalStatements: 10,
        coveredFunctions: 2,
        totalFunctions: 2,
        coveredBranches: 2,
        totalBranches: 2
      }),
      '/app/b.ts': makeFileCoverage('/app/b.ts', {
        coveredStatements: 0,
        totalStatements: 10,
        coveredFunctions: 0,
        totalFunctions: 2,
        coveredBranches: 0,
        totalBranches: 2,
        all: true
      })
    }

    const shard2 = {
      '/app/a.ts': makeFileCoverage('/app/a.ts', {
        coveredStatements: 0,
        totalStatements: 10,
        coveredFunctions: 0,
        totalFunctions: 2,
        coveredBranches: 0,
        totalBranches: 2,
        all: true
      }),
      '/app/b.ts': makeFileCoverage('/app/b.ts', {
        coveredStatements: 4,
        totalStatements: 10,
        coveredFunctions: 1,
        totalFunctions: 2,
        coveredBranches: 1,
        totalBranches: 2
      })
    }

    const { fileCount, summary } = mergeCoveragePayloads([shard1, shard2])
    expect(fileCount).toBe(2)
    expect(summary.statements.pct).toBe(70)
    expect(summary.lines.pct).toBe(70)
    expect(summary.functions.pct).toBe(75)
    expect(summary.branches.pct).toBe(75)

    const passEval = evaluateCoverageThresholds(summary, {
      statements: 60,
      branches: 55,
      functions: 60,
      lines: 65
    })
    expect(passEval.ok).toBe(true)
    expect(passEval.failures).toEqual([])
  })

  it('fails evaluation when any metric drops below its threshold', () => {
    const shard = {
      '/app/only.ts': makeFileCoverage('/app/only.ts', {
        coveredStatements: 5,
        totalStatements: 10,
        coveredFunctions: 1,
        totalFunctions: 2,
        coveredBranches: 1,
        totalBranches: 2
      })
    }

    const { summary } = mergeCoveragePayloads([shard])
    const evaluation = evaluateCoverageThresholds(summary, {
      statements: 60,
      branches: 55,
      functions: 60,
      lines: 65
    })

    expect(evaluation.ok).toBe(false)
    expect(evaluation.failures).toHaveLength(4)
    expect(evaluation.failures.join('\n')).toMatch(/statements/)
    expect(evaluation.failures.join('\n')).toMatch(/branches/)
    expect(evaluation.failures.join('\n')).toMatch(/functions/)
    expect(evaluation.failures.join('\n')).toMatch(/lines/)
  })

  it('merges files on disk, writes markdown summary, and enforces expected-shards', () => {
    const dir = mkdtempSync(join(tmpdir(), 'euframe-cov-test-'))
    tempDirs.push(dir)

    const shard1Path = join(dir, 'shard-1.json')
    const shard2Path = join(dir, 'shard-2.json')
    const summaryPath = join(dir, 'summary.md')

    writeFileSync(shard1Path, JSON.stringify({
      '/app/a.ts': makeFileCoverage('/app/a.ts', {
        coveredStatements: 7,
        totalStatements: 10,
        coveredFunctions: 2,
        totalFunctions: 2,
        coveredBranches: 2,
        totalBranches: 2
      })
    }))
    writeFileSync(shard2Path, JSON.stringify({
      '/app/b.ts': makeFileCoverage('/app/b.ts', {
        coveredStatements: 7,
        totalStatements: 10,
        coveredFunctions: 2,
        totalFunctions: 2,
        coveredBranches: 2,
        totalBranches: 2
      })
    }))

    expect(mergeCoverageFiles([shard1Path, shard2Path]).fileCount).toBe(2)

    const result = runCli([
      '--config', DEFAULT_VITEST_CONFIG,
      '--expected-shards', '2',
      '--summary-file', summaryPath,
      shard1Path,
      shard2Path
    ])
    expect(result.ok).toBe(true)
    expect(readFileSync(summaryPath, 'utf8')).toContain('## Merged Unit Test Coverage')

    expect(() => runCli([
      '--config', DEFAULT_VITEST_CONFIG,
      '--expected-shards', '4',
      shard1Path,
      shard2Path
    ])).toThrow(/Expected 4 coverage shard file/)
  })
})
