import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MANIFEST,
  DEFAULT_REPO,
  DEFAULT_WORKFLOW,
  REQUIRED_GATE_CONTEXT,
  buildRemediationCommand,
  checkBranchProtection,
  compareRulesets,
  fetchLiveRulesets,
  loadManifest,
  loadWorkflow,
  parseCliArgs,
  parseWorkflowJobs,
  validateBranchProtectionConfig,
  validateManifest,
  validateWorkflow
} from '../../scripts/check-branch-protection.mjs'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

function makeLiveRuleset(overrides: Record<string, unknown> = {}) {
  const manifest = loadManifest(DEFAULT_MANIFEST)
  return {
    id: 31037215,
    node_id: 'RRS_test',
    source_type: 'Repository',
    source: DEFAULT_REPO,
    created_at: '2026-12-31T00:00:00Z',
    updated_at: '2027-01-01T13:58:39Z',
    ...clone(manifest),
    ...overrides
  }
}

describe('branch protection manifest and workflow alignment', () => {
  it('validates the repository manifest and quality workflow', () => {
    const { ok, manifest, workflow } = validateBranchProtectionConfig({
      manifestPath: DEFAULT_MANIFEST,
      workflowPath: DEFAULT_WORKFLOW
    })

    expect(ok).toBe(true)
    expect(manifest.target).toBe('branch')
    expect(manifest.enforcement).toBe('active')
    expect(manifest.conditions.ref_name.include).toEqual(['~DEFAULT_BRANCH'])
    expect(manifest.conditions.ref_name.exclude).toEqual([])

    const statusRule = manifest.rules.find((rule: { type: string }) => rule.type === 'required_status_checks')
    expect(statusRule.parameters.required_status_checks).toEqual([
      { context: REQUIRED_GATE_CONTEXT, integration_id: 15368 }
    ])

    expect(workflow.gateJob.id).toBe('ci-gate')
    expect(workflow.gateJob.needs).toEqual(expect.arrayContaining(['quality', 'build', 'browser']))
    expect(workflow.qualityJob.id).toBe('quality')
    expect(workflow.qualityJob.needs).toEqual(expect.arrayContaining(['static-checks', 'unit-tests']))
  })

  it('rejects a manifest requiring quality instead of ci-gate', () => {
    const invalid = clone(loadManifest(DEFAULT_MANIFEST))
    const statusRule = invalid.rules.find((rule: { type: string }) => rule.type === 'required_status_checks')
    statusRule.parameters.required_status_checks = [
      { context: 'quality', integration_id: 15368 }
    ]

    expect(() => validateManifest(invalid)).toThrow(/must require "ci-gate"/)
  })

  it.each([
    'quality',
    'static-checks',
    'unit-tests',
    'build',
    'browser',
    'browser-gate',
    'Build production bundle',
    'Browser tests (1/6)'
  ])('rejects manifest requiring partial upstream context "%s" directly', (forbiddenContext) => {
    const invalid = clone(loadManifest(DEFAULT_MANIFEST))
    const statusRule = invalid.rules.find((rule: { type: string }) => rule.type === 'required_status_checks')
    statusRule.parameters.required_status_checks.push({
      context: forbiddenContext,
      integration_id: 15368
    })

    expect(() => validateManifest(invalid)).toThrow(
      new RegExp(`must not require "${forbiddenContext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" directly`)
    )
  })

  it('rejects inactive enforcement, missing default branch target, or missing required rules', () => {
    const disabled = clone(loadManifest(DEFAULT_MANIFEST))
    disabled.enforcement = 'evaluate'
    expect(() => validateManifest(disabled)).toThrow(/enforcement must be "active"/)

    const wrongBranch = clone(loadManifest(DEFAULT_MANIFEST))
    wrongBranch.conditions.ref_name.include = ['refs/heads/main']
    expect(() => validateManifest(wrongBranch)).toThrow(/~DEFAULT_BRANCH/)

    for (const removedType of ['deletion', 'non_fast_forward', 'pull_request', 'required_status_checks']) {
      const missingRule = clone(loadManifest(DEFAULT_MANIFEST))
      missingRule.rules = missingRule.rules.filter((rule: { type: string }) => rule.type !== removedType)
      expect(() => validateManifest(missingRule)).toThrow(new RegExp(`missing required rule "${removedType}"`))
    }
  })

  it('validates workflow job parsing for flow lists, block lists, and custom job names', () => {
    const blockListYaml = `
name: quality
jobs:
  static-checks:
    runs-on: ubuntu-latest
  unit-tests:
    runs-on: ubuntu-latest
  quality:
    needs: [static-checks, unit-tests]
    runs-on: ubuntu-latest
  build:
    runs-on: ubuntu-latest
  browser:
    runs-on: ubuntu-latest
  final-gate:
    name: ci-gate
    needs:
      - quality
      - build
      - browser
    runs-on: ubuntu-latest
`
    const parsed = parseWorkflowJobs(blockListYaml)
    expect(parsed.get('final-gate')).toEqual({
      id: 'final-gate',
      name: 'ci-gate',
      needs: ['quality', 'build', 'browser']
    })
    const validated = validateWorkflow(blockListYaml)
    expect(validated.gateJob.id).toBe('final-gate')
    expect(validated.qualityJob.needs).toEqual(['static-checks', 'unit-tests'])
  })

  it('rejects workflows missing ci-gate, renaming ci-gate, or omitting required dependencies', () => {
    const missingGate = `
name: quality
jobs:
  quality:
    runs-on: ubuntu-latest
`
    expect(() => validateWorkflow(missingGate)).toThrow(/missing job with effective status check context "ci-gate"/)

    const renamedGate = `
name: quality
jobs:
  ci-gate:
    name: Wrong Gate Name
    needs: [quality, build, browser]
    runs-on: ubuntu-latest
`
    expect(() => validateWorkflow(renamedGate)).toThrow(/missing job with effective status check context "ci-gate"/)

    const missingBrowser = `
name: quality
jobs:
  ci-gate:
    needs: [quality, build]
    runs-on: ubuntu-latest
`
    expect(() => validateWorkflow(missingBrowser)).toThrow(/must depend on "browser" via needs/)

    const missingUnitTests = `
name: quality
jobs:
  static-checks:
    runs-on: ubuntu-latest
  quality:
    needs: [static-checks]
    runs-on: ubuntu-latest
  ci-gate:
    needs: [quality, build, browser]
    runs-on: ubuntu-latest
`
    expect(() => validateWorkflow(missingUnitTests)).toThrow(/"quality" job must depend on "unit-tests" via needs/)
  })

  it('loads the repository workflow via loadWorkflow', () => {
    const workflow = loadWorkflow(DEFAULT_WORKFLOW)
    expect(workflow.gateJob.id).toBe('ci-gate')
  })
})

describe('live GitHub ruleset parity comparison', () => {
  it('passes when live ruleset matches manifest (including extra GitHub fields)', () => {
    const manifest = loadManifest(DEFAULT_MANIFEST)
    const live = makeLiveRuleset()
    const prRule = live.rules.find((rule: { type: string }) => rule.type === 'pull_request')
    prRule.parameters.allowed_merge_methods = ['merge', 'squash', 'rebase']

    const result = compareRulesets(manifest, [live])
    expect(result.ok).toBe(true)
    expect(result.drifts).toEqual([])
    expect(result.matchedRuleset.id).toBe(31037215)
  })

  it('detects live ruleset 31037215 drift requiring only quality and formats exact PUT remediation', () => {
    const manifest = loadManifest(DEFAULT_MANIFEST)
    const driftedLive = makeLiveRuleset()
    const statusRule = driftedLive.rules.find((rule: { type: string }) => rule.type === 'required_status_checks')
    statusRule.parameters.required_status_checks = [
      { context: 'quality', integration_id: 15368 }
    ]

    const result = compareRulesets(manifest, [driftedLive])
    expect(result.ok).toBe(false)
    expect(result.drifts).toEqual(expect.arrayContaining([
      'Missing required status check context "ci-gate"',
      expect.stringContaining('Forbidden direct required status check "quality"')
    ]))

    const remediation = buildRemediationCommand({
      repo: DEFAULT_REPO,
      matchedRuleset: result.matchedRuleset,
      manifestPath: DEFAULT_MANIFEST
    })
    expect(remediation).toBe(
      'gh api --method PUT /repos/SliyRainbow/Frontend_EUFrame_Next/rulesets/31037215 --input .github/rulesets/main-protection.json'
    )
  })

  it('detects empty ruleset list and formats POST remediation command', () => {
    const manifest = loadManifest(DEFAULT_MANIFEST)
    const result = compareRulesets(manifest, [])
    expect(result.ok).toBe(false)
    expect(result.matchedRuleset).toBeNull()
    expect(result.drifts[0]).toMatch(/No branch ruleset found/)

    expect(buildRemediationCommand({ repo: DEFAULT_REPO, matchedRuleset: null })).toBe(
      'gh api --method POST /repos/SliyRainbow/Frontend_EUFrame_Next/rulesets --input .github/rulesets/main-protection.json'
    )
  })

  it('detects enforcement drift, wrong integration_id, and missing rules', () => {
    const manifest = loadManifest(DEFAULT_MANIFEST)

    const disabled = compareRulesets(manifest, [makeLiveRuleset({ enforcement: 'disabled' })])
    expect(disabled.ok).toBe(false)
    expect(disabled.drifts.some(drift => /enforcement drift/i.test(drift))).toBe(true)

    const wrongIntegration = makeLiveRuleset()
    const statusRule = wrongIntegration.rules.find((rule: { type: string }) => rule.type === 'required_status_checks')
    statusRule.parameters.required_status_checks = [{ context: 'ci-gate', integration_id: null }]
    const integrationResult = compareRulesets(manifest, [wrongIntegration])
    expect(integrationResult.ok).toBe(false)
    expect(integrationResult.drifts.some(drift => /integration_id drift/.test(drift))).toBe(true)

    const missingRuleLive = makeLiveRuleset()
    missingRuleLive.rules = missingRuleLive.rules.filter((rule: { type: string }) => rule.type !== 'deletion')
    const missingRuleResult = compareRulesets(manifest, [missingRuleLive])
    expect(missingRuleResult.ok).toBe(false)
    expect(missingRuleResult.drifts.some(drift => drift.includes('Missing required rule "deletion"'))).toBe(true)
  })

  it('hydrates ruleset summaries via detail endpoint and sends optional token', async () => {
    const fullRuleset = makeLiveRuleset({ id: 31037215 })
    const calls: Array<{ url: string, headers: Record<string, string> }> = []
    const fakeFetch = async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, headers: init.headers })
      if (url.endsWith('/rulesets?includes_parents=false')) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { id: 31037215, name: fullRuleset.name, target: 'branch', enforcement: 'active' },
            { id: 999, name: 'Protect tags', target: 'tag', enforcement: 'active' }
          ]
        }
      }
      if (url.endsWith('/rulesets/31037215')) {
        return {
          ok: true,
          status: 200,
          json: async () => fullRuleset
        }
      }
      return { ok: false, status: 404, json: async () => ({}) }
    }

    const rulesets = await fetchLiveRulesets({
      repo: DEFAULT_REPO,
      token: 'test-token',
      fetchImpl: fakeFetch as unknown as typeof fetch
    })

    expect(calls).toHaveLength(2)
    expect(calls[0].headers.Authorization).toBe('Bearer test-token')
    expect(calls[1].url).toBe('https://api.github.com/repos/SliyRainbow/Frontend_EUFrame_Next/rulesets/31037215')
    expect(rulesets).toHaveLength(2)
    expect(rulesets[0].rules).toHaveLength(4)
  })

  it('surfaces auth hint on 403 when unauthenticated and supports gh api fallback', async () => {
    const fakeFetch = async () => ({ ok: false, status: 403, json: async () => ({}) })
    await expect(
      fetchLiveRulesets({ repo: DEFAULT_REPO, token: '', fetchImpl: fakeFetch as unknown as typeof fetch })
    ).rejects.toThrow(/HTTP 403.*GITHUB_TOKEN/)

    const fullRuleset = makeLiveRuleset({ id: 31037215 })
    const fakeGh = (args: string[]) => {
      if (args[1] === `repos/${DEFAULT_REPO}/rulesets?includes_parents=false`) {
        return {
          status: 0,
          stdout: JSON.stringify([{ id: 31037215, name: fullRuleset.name, target: 'branch', enforcement: 'active' }]),
          stderr: ''
        }
      }
      if (args[1] === `repos/${DEFAULT_REPO}/rulesets/31037215`) {
        return { status: 0, stdout: JSON.stringify(fullRuleset), stderr: '' }
      }
      return { status: 1, stdout: '', stderr: 'not found' }
    }

    const ghRulesets = await fetchLiveRulesets({
      repo: DEFAULT_REPO,
      token: '',
      fetchImpl: fakeFetch as unknown as typeof fetch,
      execGh: fakeGh
    })
    expect(ghRulesets).toHaveLength(1)
    expect(ghRulesets[0].id).toBe(31037215)
  })

  it('supports offline mode, --live-file snapshots, and CLI argument parsing', async () => {
    const localResult = await checkBranchProtection()
    expect(localResult.ok).toBe(true)
    expect(localResult.mode).toBe('local')

    const dir = mkdtempSync(join(tmpdir(), 'euframe-branch-protection-'))
    try {
      const liveFile = join(dir, 'live.json')
      writeFileSync(liveFile, JSON.stringify([makeLiveRuleset()]), 'utf8')
      const liveOk = await checkBranchProtection({ liveFile })
      expect(liveOk.ok).toBe(true)
      expect(liveOk.mode).toBe('live')
      expect(liveOk.remediationCommand).toBeNull()

      const drifted = makeLiveRuleset()
      const statusRule = drifted.rules.find((rule: { type: string }) => rule.type === 'required_status_checks')
      statusRule.parameters.required_status_checks = [{ context: 'quality', integration_id: 15368 }]
      writeFileSync(liveFile, JSON.stringify([drifted]), 'utf8')

      const liveDrift = await checkBranchProtection({ liveFile })
      expect(liveDrift.ok).toBe(false)
      expect(liveDrift.remediationCommand).toContain('PUT /repos/SliyRainbow/Frontend_EUFrame_Next/rulesets/31037215')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }

    const parsed = parseCliArgs(['--live', '--repo', 'owner/repo', '--json'])
    expect(parsed.live).toBe(true)
    expect(parsed.repo).toBe('owner/repo')
    expect(parsed.json).toBe(true)
    expect(() => parseCliArgs(['--bogus'])).toThrow(/Unknown argument/)
    expect(() => parseCliArgs(['--repo'])).toThrow(/Missing value for --repo/)
  })
})
