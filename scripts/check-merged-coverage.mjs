import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCoverageMap } from '@vitest/istanbul-lib-coverage'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_VITEST_CONFIG = resolve(REPO_ROOT, 'vitest.config.ts')
export const COVERAGE_METRICS = ['statements', 'branches', 'functions', 'lines']

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

/**
 * Parse global coverage thresholds from vitest.config.ts so the merged-coverage
 * gate uses the exact same thresholds as local `npm run test:coverage`.
 * @param {string} configSource Raw vitest.config.ts content.
 */
export function parseVitestThresholds(configSource) {
  if (typeof configSource !== 'string') {
    throw new Error('Invalid vitest config content: expected string')
  }

  const cleaned = stripComments(configSource)
  const blockMatch = /\bthresholds\s*:\s*\{([\s\S]*?)\}/.exec(cleaned)
  if (!blockMatch) {
    throw new Error('Could not find coverage.thresholds block in vitest.config.ts')
  }

  const block = blockMatch[1]
  const thresholds = {}
  for (const metric of COVERAGE_METRICS) {
    const metricMatch = new RegExp(`\\b${metric}\\s*:\\s*(\\d+(?:\\.\\d+)?)`).exec(block)
    if (!metricMatch) {
      throw new Error(`Missing coverage threshold for "${metric}" in vitest.config.ts`)
    }
    thresholds[metric] = Number(metricMatch[1])
  }

  return thresholds
}

export function loadVitestThresholds(configPath = DEFAULT_VITEST_CONFIG) {
  const source = readFileSync(configPath, 'utf8')
  return parseVitestThresholds(source)
}

/**
 * Merge one or more Istanbul JSON coverage payloads (from `@vitest/coverage-v8`)
 * and return the aggregated global summary.
 * @param {Array<Record<string, unknown>>} coveragePayloads Parsed JSON objects.
 */
export function mergeCoveragePayloads(coveragePayloads) {
  if (!Array.isArray(coveragePayloads) || coveragePayloads.length === 0) {
    throw new Error('At least one coverage payload is required to merge')
  }

  const coverageMap = createCoverageMap({})
  for (const payload of coveragePayloads) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Invalid coverage JSON payload: expected an object keyed by file path')
    }
    coverageMap.merge(payload)
  }

  const fileCount = coverageMap.files().length
  if (fileCount === 0) {
    throw new Error('Merged coverage map contains 0 source files')
  }

  return {
    fileCount,
    summary: coverageMap.getCoverageSummary().toJSON()
  }
}

export function mergeCoverageFiles(filePaths) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    throw new Error('No coverage JSON files provided')
  }

  const payloads = filePaths.map((filePath) => {
    if (!existsSync(filePath)) {
      throw new Error(`Coverage file not found: ${filePath}`)
    }
    const raw = readFileSync(filePath, 'utf8').trim()
    if (!raw) {
      throw new Error(`Coverage file is empty: ${filePath}`)
    }
    return JSON.parse(raw)
  })

  return mergeCoveragePayloads(payloads)
}

export function evaluateCoverageThresholds(summary, thresholds) {
  const results = []
  const failures = []

  for (const metric of COVERAGE_METRICS) {
    const entry = summary?.[metric]
    const threshold = thresholds?.[metric]
    const pct = typeof entry?.pct === 'number' ? entry.pct : Number.NaN
    const covered = typeof entry?.covered === 'number' ? entry.covered : 0
    const total = typeof entry?.total === 'number' ? entry.total : 0
    const ok = Number.isFinite(pct) && pct >= threshold

    const item = { metric, pct, covered, total, threshold, ok }
    results.push(item)
    if (!ok) {
      failures.push(
        `Coverage for ${metric} (${Number.isFinite(pct) ? `${pct}%` : 'unknown'}) `
        + `does not meet global threshold (${threshold}%)`
      )
    }
  }

  return {
    ok: failures.length === 0,
    results,
    failures
  }
}

export function formatCoverageMarkdown({ shardCount, fileCount, evaluation }) {
  const lines = [
    '## Merged Unit Test Coverage',
    '',
    `- Shards merged: **${shardCount}**`,
    `- Source files covered: **${fileCount}**`,
    '',
    '| Metric | Covered | Total | Actual | Threshold | Status |',
    '| --- | ---: | ---: | ---: | ---: | :---: |'
  ]

  for (const item of evaluation.results) {
    const status = item.ok ? 'PASS' : 'FAIL'
    const pctText = Number.isFinite(item.pct) ? `${item.pct.toFixed(2)}%` : 'N/A'
    lines.push(
      `| ${item.metric} | ${item.covered} | ${item.total} | ${pctText} | ${item.threshold}% | ${status} |`
    )
  }

  lines.push('')
  return `${lines.join('\n')}\n`
}

function readNextFlagValue(argv, index, flag) {
  const value = argv[index + 1]
  if (!value || value.startsWith('-')) {
    throw new Error(`Missing value for ${flag}`)
  }
  return value
}

export function parseCliArgs(argv) {
  const options = {
    config: DEFAULT_VITEST_CONFIG,
    expectedShards: null,
    summaryFile: process.env.GITHUB_STEP_SUMMARY || null,
    files: [],
    help: false
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--config') {
      options.config = resolve(readNextFlagValue(argv, i, arg))
      i += 1
    } else if (arg === '--expected-shards') {
      const raw = readNextFlagValue(argv, i, arg)
      const parsed = Number(raw)
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --expected-shards value "${raw}": expected positive integer`)
      }
      options.expectedShards = parsed
      i += 1
    } else if (arg === '--summary-file') {
      options.summaryFile = readNextFlagValue(argv, i, arg)
      i += 1
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown argument: ${arg}`)
    } else {
      options.files.push(resolve(arg))
    }
  }

  return options
}

export function runCli(argv = process.argv.slice(2)) {
  const options = parseCliArgs(argv)
  if (options.help) {
    process.stdout.write(
      'Usage: node scripts/check-merged-coverage.mjs [--config vitest.config.ts] '
      + '[--expected-shards N] [--summary-file path] <coverage-final.json...>\n'
    )
    return { ok: true, help: true }
  }

  if (options.expectedShards !== null && options.files.length !== options.expectedShards) {
    throw new Error(
      `Expected ${options.expectedShards} coverage shard file(s), received ${options.files.length}`
    )
  }

  const thresholds = loadVitestThresholds(options.config)
  const { fileCount, summary } = mergeCoverageFiles(options.files)
  const evaluation = evaluateCoverageThresholds(summary, thresholds)

  const summaryLine = evaluation.results
    .map(item => `${item.metric}=${item.pct.toFixed(2)}% (min ${item.threshold}%)`)
    .join(', ')
  process.stdout.write(
    `Merged ${options.files.length} coverage shard(s) across ${fileCount} file(s): ${summaryLine}\n`
  )

  if (options.summaryFile) {
    appendFileSync(
      options.summaryFile,
      formatCoverageMarkdown({
        shardCount: options.files.length,
        fileCount,
        evaluation
      })
    )
  }

  if (!evaluation.ok) {
    for (const failure of evaluation.failures) {
      process.stderr.write(`ERROR: ${failure}\n`)
    }
    process.exitCode = 1
  }

  return {
    ok: evaluation.ok,
    fileCount,
    summary,
    thresholds,
    evaluation
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runCli()
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
