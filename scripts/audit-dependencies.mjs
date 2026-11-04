import { spawnSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const rejectedAdvisoryUrl = 'https://github.com/advisories/GHSA-gcqx-w48m-w2h4'
export const rejectedCveId = 'CVE-2026-93753'
export const cveRecordUrl = `https://cveawg.mitre.org/api/cve/${rejectedCveId}`
const rejectedReason = 'This CVE ID has been rejected because it does not describe a security vulnerability.'
const severities = ['info', 'low', 'moderate', 'high', 'critical']

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function advisoryKey(advisory) {
  return JSON.stringify([advisory.name, advisory.dependency, advisory.url, advisory.range, advisory.severity])
}

function matchesRejectedAdvisory(advisory) {
  return advisory.name === 'deepmerge' && advisory.dependency === 'deepmerge'
    && advisory.url === rejectedAdvisoryUrl && advisory.severity === 'low'
    && advisory.range === '>=4.2.0 <=4.3.1'
}

function sourceAdvisories(vulnerabilities, packageName, visited = new Set()) {
  if (!Object.hasOwn(vulnerabilities, packageName)) {
    throw new Error(`Unknown audit dependency: ${packageName}`)
  }
  if (visited.has(packageName)) return []
  const nextVisited = new Set([...visited, packageName])
  return vulnerabilities[packageName].via.flatMap(source => {
    if (typeof source === 'string') return sourceAdvisories(vulnerabilities, source, nextVisited)
    if (!isRecord(source) || !severities.includes(source.severity)
      || ['name', 'dependency', 'url', 'range'].some(key => typeof source[key] !== 'string' || !source[key])) {
      throw new Error(`Invalid advisory for ${packageName}`)
    }
    return [source]
  })
}

export function assessNpmAudit(report, cveRecord) {
  if (!isRecord(report) || report.auditReportVersion !== 2 || report.error
    || !isRecord(report.vulnerabilities) || !isRecord(report.metadata?.vulnerabilities)) {
    throw new Error('Invalid npm audit report')
  }
  const entries = Object.entries(report.vulnerabilities)
  const counts = Object.fromEntries(severities.map(severity => [severity, 0]))
  for (const [packageName, entry] of entries) {
    if (!isRecord(entry) || entry.name !== packageName || !severities.includes(entry.severity)
      || !Array.isArray(entry.via) || entry.via.length === 0) {
      throw new Error(`Invalid audit entry: ${packageName}`)
    }
    counts[entry.severity]++
  }
  if (report.metadata.vulnerabilities.total !== entries.length
    || severities.some(severity => report.metadata.vulnerabilities[severity] !== counts[severity])) {
    throw new Error('Inconsistent npm audit counts')
  }
  const advisories = new Map()
  const packageSources = new Map()
  for (const [packageName, entry] of entries) {
    const sources = sourceAdvisories(report.vulnerabilities, packageName)
    if (sources.length === 0) throw new Error(`Unresolved audit dependency: ${packageName}`)
    const severity = severities[Math.max(...sources.map(source => severities.indexOf(source.severity)))]
    if (entry.severity !== severity) throw new Error(`Inconsistent audit severity: ${packageName}`)
    packageSources.set(packageName, sources)
    for (const source of sources) advisories.set(advisoryKey(source), source)
  }
  const allAdvisories = [...advisories.values()]
  const hasRejectedAdvisory = allAdvisories.some(matchesRejectedAdvisory)
  if (hasRejectedAdvisory && (cveRecord?.cveMetadata?.cveId !== rejectedCveId
    || cveRecord?.cveMetadata?.state !== 'REJECTED'
    || !Array.isArray(cveRecord?.containers?.cna?.rejectedReasons)
    || !cveRecord.containers.cna.rejectedReasons.some(reason => reason.lang === 'en' && reason.value === rejectedReason))) {
    throw new Error('The exact CVE rejection could not be verified; the advisory remains blocking')
  }
  return {
    rawCounts: report.metadata.vulnerabilities,
    blocking: allAdvisories.filter(advisory => !matchesRejectedAdvisory(advisory)),
    rejected: hasRejectedAdvisory ? [{
      advisory: rejectedAdvisoryUrl,
      cve: rejectedCveId,
      reason: rejectedReason,
      source: cveRecordUrl,
      packages: [...packageSources.entries()]
        .filter(([, sources]) => sources.every(matchesRejectedAdvisory))
        .map(([packageName]) => packageName).sort()
    }] : []
  }
}

export async function readCveRecord(fetchRecord = fetch) {
  const response = await fetchRecord(cveRecordUrl, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000)
  })
  if (!response.ok) throw new Error(`CVE record request failed: HTTP ${response.status}`)
  return response.json()
}

async function main() {
  if (!process.env.npm_execpath) throw new Error('Run this check with npm run audit:dependencies')
  const outputDirectory = resolve('.euframe-cache/dependency-audit')
  await mkdir(outputDirectory, { recursive: true })
  const audit = spawnSync(process.execPath, [process.env.npm_execpath, 'audit', '--json', '--include=dev', '--audit-level=low'], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 120_000
  })
  await writeFile(resolve(outputDirectory, 'npm-audit.json'), audit.stdout || '')
  if (audit.error || ![0, 1].includes(audit.status)) throw new Error('npm audit did not complete successfully')
  const report = JSON.parse(audit.stdout)
  let cveRecord
  if (Object.values(report.vulnerabilities || {}).some(entry => Array.isArray(entry?.via)
    && entry.via.some(source => source?.url === rejectedAdvisoryUrl))) {
    cveRecord = await readCveRecord()
    await writeFile(resolve(outputDirectory, `${rejectedCveId}.json`), JSON.stringify(cveRecord, null, 2))
  }
  const assessment = { checkedAt: new Date().toISOString(), ...assessNpmAudit(report, cveRecord) }
  await writeFile(resolve(outputDirectory, 'assessment.json'), JSON.stringify(assessment, null, 2))
  process.stdout.write(`${JSON.stringify(assessment, null, 2)}\n`)
  process.exitCode = assessment.blocking.length > 0 ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(error => {
    process.stderr.write(`Dependency audit failed: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
