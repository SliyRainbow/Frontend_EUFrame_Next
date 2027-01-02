import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_REPO = 'SliyRainbow/Frontend_EUFrame_Next'
export const DEFAULT_API_BASE = 'https://api.github.com'
export const DEFAULT_MANIFEST = resolve(REPO_ROOT, '.github', 'rulesets', 'main-protection.json')
export const DEFAULT_WORKFLOW = resolve(REPO_ROOT, '.github', 'workflows', 'quality.yml')
export const REQUIRED_GATE_CONTEXT = 'ci-gate'
export const REQUIRED_GATE_NEEDS = ['quality', 'build', 'browser']
export const REQUIRED_QUALITY_CONTEXT = 'quality'
export const REQUIRED_QUALITY_NEEDS = ['static-checks', 'unit-tests']
export const FORBIDDEN_DIRECT_CHECK_CONTEXTS = new Set([
  'quality',
  'static-checks',
  'unit-tests',
  'build',
  'browser',
  'browser-gate',
  'Build production bundle'
])

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const FORBIDDEN_BROWSER_SHARD_RE = /^Browser tests\b/

function readTextFile(filePath) {
  return readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '')
}

function readJsonFile(filePath) {
  return JSON.parse(readTextFile(filePath))
}

function getRulesByType(rules) {
  const byType = new Map()
  if (!Array.isArray(rules)) return byType
  for (const rule of rules) {
    if (rule && typeof rule.type === 'string') {
      byType.set(rule.type, rule)
    }
  }
  return byType
}

export function isForbiddenDirectCheckContext(context) {
  return typeof context === 'string'
    && (FORBIDDEN_DIRECT_CHECK_CONTEXTS.has(context) || FORBIDDEN_BROWSER_SHARD_RE.test(context))
}

function stripYamlScalar(rawValue) {
  const trimmed = rawValue.trim()
  if (!trimmed) return ''
  if (
    (trimmed.startsWith('\'') && trimmed.endsWith('\'') && trimmed.length >= 2)
    || (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed.replace(/\s+#.*$/, '').trim()
}

function parseFlowSequence(rawValue) {
  const stripped = rawValue.replace(/\s+#.*$/, '').trim()
  if (!stripped.startsWith('[') || !stripped.endsWith(']')) {
    return null
  }
  const inner = stripped.slice(1, -1).trim()
  if (!inner) return []
  return inner
    .split(',')
    .map(item => stripYamlScalar(item))
    .filter(Boolean)
}

/**
 * Parse top-level job entries (`name` and `needs`) from a GitHub Actions workflow YAML file.
 * @param {string} yamlText Raw YAML content.
 */
export function parseWorkflowJobs(yamlText) {
  if (typeof yamlText !== 'string') {
    throw new Error('Invalid workflow YAML: expected string content')
  }

  const lines = yamlText.replace(/\r\n/g, '\n').split('\n')
  const jobs = new Map()

  let inJobsSection = false
  let jobIndent = null
  let currentJob = null
  let propIndent = null
  let collectingNeedsIndent = null
  let blockScalarIndent = null

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const indent = rawLine.length - rawLine.trimStart().length

    if (blockScalarIndent !== null) {
      if (indent > blockScalarIndent) continue
      blockScalarIndent = null
    }

    if (!inJobsSection) {
      if (indent === 0 && /^jobs\s*:\s*(?:#.*)?$/.test(trimmed)) {
        inJobsSection = true
      }
      continue
    }

    if (indent === 0) {
      break
    }

    if (collectingNeedsIndent !== null) {
      if (indent > collectingNeedsIndent && trimmed.startsWith('-')) {
        const value = stripYamlScalar(trimmed.slice(1))
        if (value && currentJob) {
          currentJob.needs.push(value)
        }
        continue
      }
      if (indent === collectingNeedsIndent && trimmed.startsWith('-')) {
        const value = stripYamlScalar(trimmed.slice(1))
        if (value && currentJob) {
          currentJob.needs.push(value)
        }
        continue
      }
      collectingNeedsIndent = null
    }

    if (jobIndent === null) {
      jobIndent = indent
    }

    if (indent === jobIndent) {
      const jobMatch = /^([A-Za-z0-9_-]+)\s*:\s*(?:#.*)?$/.exec(trimmed)
      if (!jobMatch) continue
      const jobId = jobMatch[1]
      currentJob = { id: jobId, name: null, needs: [] }
      jobs.set(jobId, currentJob)
      propIndent = null
      continue
    }

    if (!currentJob || indent < jobIndent) continue

    if (propIndent === null) {
      propIndent = indent
    }

    if (indent !== propIndent) continue

    const propMatch = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(trimmed)
    if (!propMatch) continue

    const key = propMatch[1]
    const rawRest = propMatch[2] ?? ''
    const restTrimmed = rawRest.trim()

    if (/^[|>][+-]?\d*(?:\s+#.*)?$/.test(restTrimmed)) {
      blockScalarIndent = indent
      continue
    }

    if (key === 'name') {
      const parsedName = stripYamlScalar(rawRest)
      if (parsedName) {
        currentJob.name = parsedName
      }
    } else if (key === 'needs') {
      if (!restTrimmed || restTrimmed.startsWith('#')) {
        collectingNeedsIndent = indent
      } else {
        const flowItems = parseFlowSequence(rawRest)
        if (flowItems !== null) {
          currentJob.needs.push(...flowItems)
        } else {
          const single = stripYamlScalar(rawRest)
          if (single) {
            currentJob.needs.push(single)
          }
        }
      }
    }
  }

  return jobs
}

export function validateManifest(manifest, sourceLabel = 'manifest') {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Invalid ruleset manifest in ${sourceLabel}: expected JSON object`)
  }
  if (typeof manifest.name !== 'string' || !manifest.name.trim()) {
    throw new Error(`Invalid ruleset manifest in ${sourceLabel}: missing non-empty name`)
  }
  if (manifest.target !== 'branch') {
    throw new Error(`Invalid ruleset manifest in ${sourceLabel}: target must be "branch"`)
  }
  if (manifest.enforcement !== 'active') {
    throw new Error(`Invalid ruleset manifest in ${sourceLabel}: enforcement must be "active"`)
  }

  const includes = manifest?.conditions?.ref_name?.include
  if (!Array.isArray(includes) || !includes.includes('~DEFAULT_BRANCH')) {
    throw new Error(
      `Invalid ruleset manifest in ${sourceLabel}: conditions.ref_name.include must contain "~DEFAULT_BRANCH"`
    )
  }

  if (!Array.isArray(manifest.rules)) {
    throw new Error(`Invalid ruleset manifest in ${sourceLabel}: rules must be an array`)
  }

  const rulesByType = getRulesByType(manifest.rules)
  for (const requiredType of ['deletion', 'non_fast_forward', 'pull_request', 'required_status_checks']) {
    if (!rulesByType.has(requiredType)) {
      throw new Error(`Invalid ruleset manifest in ${sourceLabel}: missing required rule "${requiredType}"`)
    }
  }

  const checks = rulesByType.get('required_status_checks')?.parameters?.required_status_checks
  if (!Array.isArray(checks) || !checks.some(check => check?.context === REQUIRED_GATE_CONTEXT)) {
    throw new Error(
      `Invalid ruleset manifest in ${sourceLabel}: required_status_checks must require "${REQUIRED_GATE_CONTEXT}"`
    )
  }
  for (const check of checks) {
    if (isForbiddenDirectCheckContext(check?.context)) {
      throw new Error(
        `Invalid ruleset manifest in ${sourceLabel}: must not require "${check.context}" directly`
      )
    }
  }
}

export function loadManifest(manifestPath = DEFAULT_MANIFEST) {
  const manifest = readJsonFile(manifestPath)
  validateManifest(manifest, manifestPath)
  return manifest
}

export function validateWorkflow(yamlText, sourceLabel = 'workflow') {
  const jobs = parseWorkflowJobs(yamlText)
  if (jobs.size === 0) {
    throw new Error(`Invalid workflow in ${sourceLabel}: no jobs found`)
  }

  let gateJob = null
  for (const job of jobs.values()) {
    const effectiveContext = job.name || job.id
    if (effectiveContext === REQUIRED_GATE_CONTEXT) {
      gateJob = job
      break
    }
  }

  if (!gateJob) {
    throw new Error(
      `Invalid workflow in ${sourceLabel}: missing job with effective status check context "${REQUIRED_GATE_CONTEXT}"`
    )
  }

  const missingNeeds = REQUIRED_GATE_NEEDS.filter(dep => !gateJob.needs.includes(dep))
  if (missingNeeds.length > 0) {
    throw new Error(
      `Invalid workflow in ${sourceLabel}: "${REQUIRED_GATE_CONTEXT}" job must depend on `
      + `${missingNeeds.map(dep => `"${dep}"`).join(', ')} via needs`
    )
  }

  let qualityJob = null
  for (const job of jobs.values()) {
    const effectiveContext = job.name || job.id
    if (effectiveContext === REQUIRED_QUALITY_CONTEXT) {
      qualityJob = job
      break
    }
  }

  if (!qualityJob) {
    throw new Error(
      `Invalid workflow in ${sourceLabel}: missing job with effective status check context "${REQUIRED_QUALITY_CONTEXT}"`
    )
  }

  const missingQualityNeeds = REQUIRED_QUALITY_NEEDS.filter(dep => !qualityJob.needs.includes(dep))
  if (missingQualityNeeds.length > 0) {
    throw new Error(
      `Invalid workflow in ${sourceLabel}: "${REQUIRED_QUALITY_CONTEXT}" job must depend on `
      + `${missingQualityNeeds.map(dep => `"${dep}"`).join(', ')} via needs`
    )
  }

  return {
    jobs,
    gateJob,
    qualityJob
  }
}

export function loadWorkflow(workflowPath = DEFAULT_WORKFLOW) {
  const yamlText = readTextFile(workflowPath)
  return validateWorkflow(yamlText, workflowPath)
}

export function validateBranchProtectionConfig({
  manifestPath = DEFAULT_MANIFEST,
  workflowPath = DEFAULT_WORKFLOW
} = {}) {
  const manifest = loadManifest(manifestPath)
  const workflow = loadWorkflow(workflowPath)
  return {
    ok: true,
    manifest,
    workflow
  }
}

function compareRequiredStatusChecks(expectedParams, liveParams, drifts) {
  for (const key of ['strict_required_status_checks_policy', 'do_not_enforce_on_create']) {
    if (Object.hasOwn(expectedParams, key) && liveParams[key] !== expectedParams[key]) {
      drifts.push(
        `Rule "required_status_checks" parameter "${key}" drift: `
        + `expected ${JSON.stringify(expectedParams[key])}, found ${JSON.stringify(liveParams[key])}`
      )
    }
  }

  const expectedChecks = Array.isArray(expectedParams.required_status_checks)
    ? expectedParams.required_status_checks
    : []
  const liveChecks = Array.isArray(liveParams.required_status_checks)
    ? liveParams.required_status_checks
    : []

  for (const expectedCheck of expectedChecks) {
    const matchingLive = liveChecks.find(item => item?.context === expectedCheck.context)
    if (!matchingLive) {
      drifts.push(`Missing required status check context "${expectedCheck.context}"`)
      continue
    }
    if (
      Object.hasOwn(expectedCheck, 'integration_id')
      && matchingLive.integration_id !== expectedCheck.integration_id
    ) {
      drifts.push(
        `Required status check "${expectedCheck.context}" integration_id drift: `
        + `expected ${JSON.stringify(expectedCheck.integration_id)}, `
        + `found ${JSON.stringify(matchingLive.integration_id)}`
      )
    }
  }

  for (const liveCheck of liveChecks) {
    if (isForbiddenDirectCheckContext(liveCheck?.context)) {
      drifts.push(
        `Forbidden direct required status check "${liveCheck.context}" is configured `
        + `(require only "${REQUIRED_GATE_CONTEXT}" so quality, build, and browser shards are gated together)`
      )
    }
  }
}

export function compareRulesets(manifest, liveRulesets) {
  validateManifest(manifest)

  if (!Array.isArray(liveRulesets)) {
    return {
      ok: false,
      matchedRuleset: null,
      drifts: ['Live rulesets payload must be an array']
    }
  }

  const branchRulesets = liveRulesets.filter(item => item && item.target === manifest.target)
  let matched = branchRulesets.find(item => item.name === manifest.name) || null
  const drifts = []

  if (!matched) {
    matched = branchRulesets.find(
      item => Array.isArray(item?.conditions?.ref_name?.include)
        && item.conditions.ref_name.include.includes('~DEFAULT_BRANCH')
    ) || null
    if (!matched) {
      drifts.push(
        `No branch ruleset found matching "${manifest.name}" or targeting "~DEFAULT_BRANCH" `
        + `(found ${liveRulesets.length} ruleset(s))`
      )
      return { ok: false, matchedRuleset: null, drifts }
    }
    drifts.push(`Ruleset name drift: expected "${manifest.name}", found "${matched.name}"`)
  }

  if (matched.enforcement !== manifest.enforcement) {
    drifts.push(
      `Ruleset "${matched.name}" enforcement drift: expected "${manifest.enforcement}", `
      + `found ${JSON.stringify(matched.enforcement)}`
    )
  }

  const expectedIncludes = manifest?.conditions?.ref_name?.include || []
  const actualIncludes = Array.isArray(matched?.conditions?.ref_name?.include)
    ? matched.conditions.ref_name.include
    : []
  for (const refPattern of expectedIncludes) {
    if (!actualIncludes.includes(refPattern)) {
      drifts.push(`Missing target ref in conditions.ref_name.include: "${refPattern}"`)
    }
  }

  const expectedExcludes = manifest?.conditions?.ref_name?.exclude || []
  const actualExcludes = Array.isArray(matched?.conditions?.ref_name?.exclude)
    ? matched.conditions.ref_name.exclude
    : []
  for (const refPattern of actualExcludes) {
    if (!expectedExcludes.includes(refPattern)) {
      drifts.push(`Unexpected excluded ref in conditions.ref_name.exclude: "${refPattern}"`)
    }
  }

  const liveRulesByType = getRulesByType(matched.rules)
  for (const expectedRule of manifest.rules) {
    const liveRule = liveRulesByType.get(expectedRule.type)
    if (!liveRule) {
      drifts.push(`Missing required rule "${expectedRule.type}"`)
      continue
    }

    if (expectedRule.type === 'required_status_checks') {
      compareRequiredStatusChecks(expectedRule.parameters || {}, liveRule.parameters || {}, drifts)
    } else if (expectedRule.parameters && typeof expectedRule.parameters === 'object') {
      const liveParams = liveRule.parameters || {}
      for (const [key, expectedValue] of Object.entries(expectedRule.parameters)) {
        if (liveParams[key] !== expectedValue) {
          drifts.push(
            `Rule "${expectedRule.type}" parameter "${key}" drift: `
            + `expected ${JSON.stringify(expectedValue)}, found ${JSON.stringify(liveParams[key])}`
          )
        }
      }
    }
  }

  return {
    ok: drifts.length === 0,
    matchedRuleset: matched,
    drifts
  }
}

export function buildRemediationCommand({
  repo = DEFAULT_REPO,
  matchedRuleset = null,
  manifestPath = DEFAULT_MANIFEST
} = {}) {
  const relPath = relative(REPO_ROOT, resolve(manifestPath)).replaceAll('\\', '/')
  const manifestInput = relPath && !relPath.startsWith('..') ? relPath : manifestPath
  if (matchedRuleset?.id != null) {
    return `gh api --method PUT /repos/${repo}/rulesets/${matchedRuleset.id} --input ${manifestInput}`
  }
  return `gh api --method POST /repos/${repo}/rulesets --input ${manifestInput}`
}

export function buildGitHubHeaders(token) {
  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'Frontend-EUFrame-Next-branch-protection-check',
    'X-GitHub-Api-Version': '2022-11-28'
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  return headers
}

async function fetchGitHubJson(url, { token, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: buildGitHubHeaders(token),
    signal: AbortSignal.timeout(30_000)
  })
  if (!response.ok) {
    const authHint = (response.status === 401 || response.status === 403) && !token
      ? ' (set GITHUB_TOKEN or authenticate with gh auth login)'
      : ''
    throw new Error(`GitHub API request failed: HTTP ${response.status} for ${url}${authHint}`)
  }
  return response.json()
}

function defaultExecGh(args) {
  return spawnSync('gh', args, {
    encoding: 'utf8',
    timeout: 30_000
  })
}

export function fetchLiveRulesetsViaGh({
  repo = DEFAULT_REPO,
  execGh = defaultExecGh
} = {}) {
  if (!REPO_PATTERN.test(repo)) {
    throw new Error(`Invalid repository format "${repo}": expected "owner/repo"`)
  }
  const listResult = execGh(['api', `repos/${repo}/rulesets?includes_parents=false`])
  if (listResult.error || listResult.status !== 0) {
    const reason = listResult.error?.message || listResult.stderr?.trim() || `exit code ${listResult.status}`
    throw new Error(`gh api failed for repos/${repo}/rulesets: ${reason}`)
  }
  const summaries = JSON.parse(listResult.stdout || '[]')
  if (!Array.isArray(summaries)) {
    throw new Error(`Unexpected response from gh api repos/${repo}/rulesets: expected JSON array`)
  }

  const detailed = []
  for (const item of summaries) {
    if (!item || typeof item !== 'object') continue
    if (Array.isArray(item.rules) && item.conditions) {
      detailed.push(item)
      continue
    }
    if (item.target && item.target !== 'branch') {
      detailed.push(item)
      continue
    }
    if (typeof item.id !== 'number' && typeof item.id !== 'string') {
      detailed.push(item)
      continue
    }
    const detailResult = execGh(['api', `repos/${repo}/rulesets/${encodeURIComponent(String(item.id))}`])
    if (detailResult.error || detailResult.status !== 0) {
      const reason = detailResult.error?.message || detailResult.stderr?.trim() || `exit code ${detailResult.status}`
      throw new Error(`gh api failed for repos/${repo}/rulesets/${item.id}: ${reason}`)
    }
    detailed.push(JSON.parse(detailResult.stdout))
  }
  return detailed
}

export async function fetchLiveRulesets({
  repo = DEFAULT_REPO,
  apiBase = DEFAULT_API_BASE,
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  fetchImpl = fetch,
  execGh = null
} = {}) {
  if (!REPO_PATTERN.test(repo)) {
    throw new Error(`Invalid repository format "${repo}": expected "owner/repo"`)
  }

  if (!token && apiBase === DEFAULT_API_BASE && (execGh || fetchImpl === fetch)) {
    try {
      return fetchLiveRulesetsViaGh({ repo, execGh: execGh || defaultExecGh })
    } catch {
      // Fall back to unauthenticated GitHub REST API if gh CLI is unavailable or unauthenticated.
    }
  }

  const base = apiBase.replace(/\/+$/, '')
  const listUrl = `${base}/repos/${repo}/rulesets?includes_parents=false`
  const summaries = await fetchGitHubJson(listUrl, { token, fetchImpl })
  if (!Array.isArray(summaries)) {
    throw new Error(`Unexpected response from ${listUrl}: expected JSON array`)
  }

  const detailed = []
  for (const item of summaries) {
    if (!item || typeof item !== 'object') continue
    if (Array.isArray(item.rules) && item.conditions) {
      detailed.push(item)
      continue
    }
    if (item.target && item.target !== 'branch') {
      detailed.push(item)
      continue
    }
    if (typeof item.id !== 'number' && typeof item.id !== 'string') {
      detailed.push(item)
      continue
    }
    const detailUrl = `${base}/repos/${repo}/rulesets/${encodeURIComponent(String(item.id))}`
    const fullRuleset = await fetchGitHubJson(detailUrl, { token, fetchImpl })
    detailed.push(fullRuleset)
  }
  return detailed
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
    repo: DEFAULT_REPO,
    apiBase: DEFAULT_API_BASE,
    manifest: DEFAULT_MANIFEST,
    workflow: DEFAULT_WORKFLOW,
    live: false,
    liveFile: null,
    json: false,
    help: false
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--live') {
      options.live = true
    } else if (arg === '--repo') {
      options.repo = readNextFlagValue(argv, i, arg)
      i += 1
    } else if (arg === '--manifest') {
      options.manifest = readNextFlagValue(argv, i, arg)
      i += 1
    } else if (arg === '--workflow') {
      options.workflow = readNextFlagValue(argv, i, arg)
      i += 1
    } else if (arg === '--api-base') {
      options.apiBase = readNextFlagValue(argv, i, arg)
      i += 1
    } else if (arg === '--live-file') {
      options.liveFile = readNextFlagValue(argv, i, arg)
      i += 1
    } else if (arg === '--json') {
      options.json = true
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  return options
}

export async function checkBranchProtection({
  repo = DEFAULT_REPO,
  apiBase = DEFAULT_API_BASE,
  manifestPath = DEFAULT_MANIFEST,
  workflowPath = DEFAULT_WORKFLOW,
  live = false,
  liveFile = null,
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  fetchImpl = fetch,
  execGh = null
} = {}) {
  const { manifest, workflow } = validateBranchProtectionConfig({ manifestPath, workflowPath })

  if (!live && !liveFile) {
    return {
      ok: true,
      mode: 'local',
      repo,
      manifestPath,
      workflowPath,
      gateJob: workflow.gateJob,
      matchedRuleset: null,
      drifts: [],
      remediationCommand: null
    }
  }

  const liveRulesets = liveFile
    ? readJsonFile(liveFile)
    : await fetchLiveRulesets({ repo, apiBase, token, fetchImpl, execGh })

  const normalizedLive = Array.isArray(liveRulesets) ? liveRulesets : [liveRulesets]
  const comparison = compareRulesets(manifest, normalizedLive)
  const remediationCommand = comparison.ok
    ? null
    : buildRemediationCommand({ repo, matchedRuleset: comparison.matchedRuleset, manifestPath })

  return {
    repo,
    mode: 'live',
    manifestPath,
    workflowPath,
    gateJob: workflow.gateJob,
    ...comparison,
    remediationCommand
  }
}

export async function runCli(argv = process.argv.slice(2)) {
  const options = parseCliArgs(argv)
  if (options.help) {
    process.stdout.write(
      'Usage: node scripts/check-branch-protection.mjs [--live] [--live-file snapshot.json] '
      + '[--repo owner/repo] [--manifest .github/rulesets/main-protection.json] '
      + '[--workflow .github/workflows/quality.yml] [--json]\n'
    )
    return { ok: true, help: true }
  }

  const result = await checkBranchProtection({
    repo: options.repo,
    apiBase: options.apiBase,
    manifestPath: options.manifest,
    workflowPath: options.workflow,
    live: options.live,
    liveFile: options.liveFile
  })

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: result.ok,
          mode: result.mode,
          repo: result.repo,
          gateJob: result.gateJob
            ? { id: result.gateJob.id, name: result.gateJob.name, needs: result.gateJob.needs }
            : null,
          matchedRulesetId: result.matchedRuleset?.id ?? null,
          matchedRulesetName: result.matchedRuleset?.name ?? null,
          drifts: result.drifts,
          remediationCommand: result.remediationCommand
        },
        null,
        2
      )}\n`
    )
  } else if (result.mode === 'local') {
    process.stdout.write(
      `Branch protection manifest & workflow OK: "${REQUIRED_GATE_CONTEXT}" gates `
      + `${result.gateJob.needs.join(', ')} and matches .github/rulesets/main-protection.json\n`
    )
  } else if (result.ok) {
    const idSuffix = result.matchedRuleset?.id != null ? ` (id=${result.matchedRuleset.id})` : ''
    process.stdout.write(
      `Branch protection OK: ${result.repo} ruleset "${result.matchedRuleset.name}"${idSuffix} `
      + 'matches .github/rulesets/main-protection.json\n'
    )
  } else {
    process.stderr.write(`Branch protection drift detected for ${result.repo}:\n`)
    for (const drift of result.drifts) {
      process.stderr.write(`  - ${drift}\n`)
    }
    if (result.remediationCommand) {
      process.stderr.write(`\nRemediate with:\n  ${result.remediationCommand}\n`)
    }
  }

  if (!result.ok) {
    process.exitCode = 1
  }
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
