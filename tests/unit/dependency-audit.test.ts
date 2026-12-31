import { describe, expect, it, vi } from 'vitest'
import {
  assessNpmAudit, cveRecordUrl, readCveRecord, rejectedAdvisoryUrl, rejectedCveId,
  picomatchAdvisoryUrl, picomatchAdvisoryRecordUrl, picomatchCveId, picomatchCveRecordUrl, readPicomatchWithdrawal
} from '../../scripts/audit-dependencies.mjs'

interface AuditEntry {
  name: string
  severity: string
  via: unknown[]
}

function finding(overrides: Partial<{ name: string, dependency: string, url: string, severity: string, range: string }> = {}) {
  return {
    name: 'deepmerge',
    dependency: 'deepmerge',
    url: rejectedAdvisoryUrl,
    severity: 'low',
    range: '>=4.2.0 <=4.3.1',
    ...overrides
  }
}

function report(vulnerabilities: Record<string, AuditEntry> = {
  deepmerge: { name: 'deepmerge', severity: 'low', via: [finding()] },
  consumer: { name: 'consumer', severity: 'low', via: ['deepmerge'] }
}) {
  const counts: Record<string, number> = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 }
  for (const entry of Object.values(vulnerabilities)) counts[entry.severity]++
  return {
    auditReportVersion: 2,
    vulnerabilities,
    metadata: { vulnerabilities: { ...counts, total: Object.keys(vulnerabilities).length } }
  }
}

function rejection() {
  return {
    cveMetadata: { cveId: rejectedCveId, state: 'REJECTED' },
    containers: { cna: { rejectedReasons: [{
      lang: 'en',
      value: 'This CVE ID has been rejected because it does not describe a security vulnerability.'
    }] } }
  }
}

function picomatchFinding(overrides: Parameters<typeof finding>[0] = {}) {
  return finding({ name: 'picomatch', dependency: 'picomatch', url: picomatchAdvisoryUrl, severity: 'high', range: '<=4.0.7', ...overrides })
}

function picomatchReport() {
  return report({
    picomatch: { name: 'picomatch', severity: 'high', via: [picomatchFinding()] },
    consumer: { name: 'consumer', severity: 'high', via: ['picomatch'] }
  })
}

function withdrawal() {
  return {
    advisory: {
      ghsa_id: 'GHSA-fc5q-39xc-vjpf', cve_id: picomatchCveId, html_url: picomatchAdvisoryUrl,
      withdrawn_at: '2026-11-18T15:38:56Z',
      description: 'Withdrawal evidence: https://github.com/micromatch/picomatch/pull/235#issuecomment-6315749381',
      vulnerabilities: [{ package: { ecosystem: 'npm', name: 'picomatch' }, vulnerable_version_range: '<= 4.0.7' }]
    },
    cve: { cveMetadata: { cveId: picomatchCveId, state: 'PUBLISHED' } }
  }
}

describe('dependency audit policy', () => {
  it('accepts a clean audit without requesting a rejection record', () => {
    expect(assessNpmAudit(report({}), undefined)).toMatchObject({ blocking: [], rejected: [] })
  })

  it('requires the exact rejected advisory and records the complete dependency chain', () => {
    const result = assessNpmAudit(report(), rejection())
    expect(result.rawCounts).toMatchObject({ low: 2, total: 2 })
    expect(result.blocking).toEqual([])
    expect(result.rejected).toEqual([expect.objectContaining({
      advisory: rejectedAdvisoryUrl,
      cve: rejectedCveId,
      source: cveRecordUrl,
      packages: ['consumer', 'deepmerge']
    })])
  })

  it.each(['info', 'low', 'moderate', 'high', 'critical'])('blocks other %s advisories', (severity) => {
    const audit = report({
      deepmerge: { name: 'deepmerge', severity, via: [finding({ severity, url: 'https://github.com/advisories/GHSA-new-issue' })] }
    })
    expect(assessNpmAudit(audit, rejection()).blocking).toHaveLength(1)
  })

  it.each([
    { name: 'another-package' },
    { dependency: 'another-package' },
    { range: '<=9.0.0' },
    { severity: 'high' }
  ])('does not expand the rejection to changed advisory fields: %j', (changes) => {
    const source = finding(changes)
    const audit = report({ deepmerge: { name: 'deepmerge', severity: source.severity, via: [source] } })
    expect(assessNpmAudit(audit, rejection()).blocking).toHaveLength(1)
  })

  it('does not hide a new advisory alongside the rejected advisory', () => {
    const audit = report()
    audit.vulnerabilities.deepmerge.via.push(finding({ url: 'https://github.com/advisories/GHSA-new-issue' }))
    const result = assessNpmAudit(audit, rejection())
    expect(result.blocking).toHaveLength(1)
    expect(result.rejected[0].packages).toEqual([])
  })

  it.each([undefined, null, {}])('fails closed without valid CVE evidence: %j', (evidence) => {
    expect(() => assessNpmAudit(report(), evidence)).toThrow('rejection could not be verified')
  })

  it('fails closed if the CVE is reinstated', () => {
    const evidence = rejection()
    evidence.cveMetadata.state = 'PUBLISHED'
    expect(() => assessNpmAudit(report(), evidence)).toThrow('rejection could not be verified')
  })

  it('rejects evidence for another CVE', () => {
    const evidence = rejection()
    evidence.cveMetadata.cveId = 'CVE-2026-00000'
    expect(() => assessNpmAudit(report(), evidence)).toThrow('rejection could not be verified')
  })

  it('does not treat a duplicate of an active CVE as a non-vulnerability', () => {
    const evidence = rejection()
    evidence.containers.cna.rejectedReasons[0].value = 'Duplicate of another active CVE.'
    expect(() => assessNpmAudit(report(), evidence)).toThrow('rejection could not be verified')
  })

  it('rejects audit errors and unsupported schemas', () => {
    expect(() => assessNpmAudit({ ...report({}), error: { code: 'ENOTFOUND' } }, undefined)).toThrow('Invalid npm audit report')
    expect(() => assessNpmAudit({ ...report({}), auditReportVersion: 3 }, undefined)).toThrow('Invalid npm audit report')
  })

  it('rejects inconsistent audit counts', () => {
    const audit = report()
    audit.metadata.vulnerabilities.total = 0
    expect(() => assessNpmAudit(audit, rejection())).toThrow('Inconsistent npm audit counts')
  })

  it('rejects empty, malformed and missing dependency evidence', () => {
    for (const via of [[], [null], ['missing']]) {
      const audit = report({ deepmerge: { name: 'deepmerge', severity: 'low', via } })
      expect(() => assessNpmAudit(audit, rejection())).toThrow()
    }
  })

  it('rejects a dependency cycle that has no advisory source', () => {
    const audit = report()
    audit.vulnerabilities.deepmerge.via = ['consumer']
    expect(() => assessNpmAudit(audit, rejection())).toThrow('Unresolved audit dependency')
  })

  it('does not dismiss a higher-severity parent based on low-severity evidence', () => {
    const audit = report({
      deepmerge: { name: 'deepmerge', severity: 'low', via: [finding()] },
      consumer: { name: 'consumer', severity: 'high', via: ['deepmerge'] }
    })
    expect(() => assessNpmAudit(audit, rejection())).toThrow('Inconsistent audit severity')
  })

  it('records the verified GitHub withdrawal, raw findings and separately published CVE status', () => {
    const result = assessNpmAudit(picomatchReport(), undefined, withdrawal())
    expect(result.rawCounts).toMatchObject({ high: 2, total: 2 })
    expect(result.blocking).toEqual([])
    expect(result.withdrawn).toEqual([expect.objectContaining({
      advisory: picomatchAdvisoryUrl, source: picomatchAdvisoryRecordUrl,
      cve: picomatchCveId, cveState: 'PUBLISHED', cveSource: picomatchCveRecordUrl,
      packages: ['consumer', 'picomatch']
    })])
  })

  it.each([
    { name: 'another-package' }, { dependency: 'another-package' },
    { url: 'https://github.com/advisories/GHSA-new-issue' }, { range: '<=5.0.0' }, { severity: 'critical' }
  ])('keeps changed or new advisory scope blocking: %j', (changes) => {
    const source = picomatchFinding(changes)
    const audit = report({ picomatch: { name: 'picomatch', severity: source.severity, via: [source] } })
    expect(assessNpmAudit(audit, undefined, withdrawal()).blocking).toHaveLength(1)
  })

  it('keeps a new advisory on the same package blocking and does not dismiss its consumers', () => {
    const audit = picomatchReport()
    audit.vulnerabilities.picomatch.via.push(picomatchFinding({ url: 'https://github.com/advisories/GHSA-new-issue' }))
    const result = assessNpmAudit(audit, undefined, withdrawal())
    expect(result.blocking).toHaveLength(1)
    expect(result.withdrawn[0].packages).toEqual([])
  })

  it.each([undefined, null, {}])('fails closed when withdrawal evidence is absent: %j', (evidence) => {
    expect(() => assessNpmAudit(picomatchReport(), undefined, evidence)).toThrow('withdrawal could not be verified')
  })

  it.each([
    { withdrawn_at: null }, { withdrawn_at: '2026-12-01T00:00:00Z' },
    { ghsa_id: 'GHSA-another-issue' }, { cve_id: 'CVE-2026-00000' },
    { html_url: 'https://example.com/advisory' }, { description: 'A different withdrawal rationale.' },
    { vulnerabilities: [] },
    { vulnerabilities: [{ package: { ecosystem: 'npm', name: 'picomatch' }, vulnerable_version_range: '<=5.0.0' }] }
  ])('fails closed if the advisory is reinstated or the verified evidence changes: %j', (changes) => {
    const evidence = withdrawal()
    expect(() => assessNpmAudit(picomatchReport(), undefined, {
      ...evidence, advisory: { ...evidence.advisory, ...changes }
    })).toThrow('withdrawal could not be verified')
  })

  it('requires the matching independent CVE record', () => {
    const evidence = withdrawal()
    evidence.cve.cveMetadata.cveId = 'CVE-2026-00000'
    expect(() => assessNpmAudit(picomatchReport(), undefined, evidence)).toThrow('withdrawal could not be verified')
  })

  it('reads both authoritative withdrawal sources without following redirects', async () => {
    const evidence = withdrawal()
    const fetchRecord = vi.fn().mockImplementation(async (url: string) => ({
      ok: true, json: async () => url === picomatchAdvisoryRecordUrl ? evidence.advisory : evidence.cve
    }))
    expect(await readPicomatchWithdrawal(fetchRecord)).toEqual(evidence)
    for (const url of [picomatchAdvisoryRecordUrl, picomatchCveRecordUrl]) {
      expect(fetchRecord).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: 'error' }))
    }
  })

  it.each([picomatchAdvisoryRecordUrl, picomatchCveRecordUrl])('fails closed when a withdrawal source is unavailable: %s', (unavailableUrl) => {
    const fetchRecord = vi.fn().mockImplementation(async (url: string) => ({
      ok: url !== unavailableUrl, status: 503, json: async () => ({})
    }))
    return expect(readPicomatchWithdrawal(fetchRecord)).rejects.toThrow('HTTP 503')
  })

  it('reads the live authoritative CVE record without following redirects', async () => {
    const fetchRecord = vi.fn().mockResolvedValue({ ok: true, json: async () => rejection() })
    expect(await readCveRecord(fetchRecord)).toEqual(rejection())
    expect(fetchRecord).toHaveBeenCalledWith(cveRecordUrl, expect.objectContaining({ redirect: 'error' }))
  })

  it('fails closed when the CVE service is unavailable or its response is invalid', async () => {
    await expect(readCveRecord(vi.fn().mockRejectedValue(new Error('network error')))).rejects.toThrow('network error')
    await expect(readCveRecord(vi.fn().mockResolvedValue({ ok: false, status: 503 }))).rejects.toThrow('HTTP 503')
    await expect(readCveRecord(vi.fn().mockResolvedValue({ ok: true, json: async () => { throw new Error('invalid JSON') } }))).rejects.toThrow('invalid JSON')
  })
})
