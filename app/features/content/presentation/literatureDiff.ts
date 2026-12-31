/**
 * 文学章节正文段落级差异对照工具。
 *
 * 面向审核台「修订稿正文对比线上版本」场景：将富文本拆分为自然段落与插图占位块，
 * 在段落数量可控时采用最长公共子序列（LCS）精确对齐，超长章节采用前后缀收敛与锚点匹配，
 * 并将连续未变更长段落折叠为上下文摘要块，便于审核员在万字章节中直接定位改动段落。
 */

export type ChapterDiffSegment
  = | { kind: 'unchanged', lines: string[] }
    | { kind: 'collapsed', lines: string[] }
    | { kind: 'removed', lines: string[] }
    | { kind: 'added', lines: string[] }

interface RawDiffOp {
  kind: 'equal' | 'remove' | 'add'
  text: string
}

const MAX_LCS_CELLS = 160_000
const CONTEXT_AROUND_CHANGE = 1

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '\''
}

/**
 * 将章节富文本 HTML 拆解为可比对的段落序列（保留插图地址标记，忽略纯空白标签差异）。
 */
export function extractChapterParagraphs(html: string | null | undefined): string[] {
  if (!html || !html.trim()) return []
  const withImageTokens = html.replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, '\n[插图: $1]\n')
  const withLineBreaks = withImageTokens
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|section|article|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')

  return decodeHtmlEntities(withLineBreaks)
    .split(/\r?\n+/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/**
 * 计算线上章节正文与送审修订正文之间的段落差异片段。
 */
export function diffChapterBodies(beforeHtml: string | null | undefined, afterHtml: string | null | undefined): ChapterDiffSegment[] {
  const before = extractChapterParagraphs(beforeHtml)
  const after = extractChapterParagraphs(afterHtml)
  if (!before.length && !after.length) return []

  const ops = computeParagraphOps(before, after)
  return groupAndCollapseOps(ops)
}

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : full
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : full
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full
  })
}

function computeParagraphOps(before: string[], after: string[]): RawDiffOp[] {
  let start = 0
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start++
  }
  let endBefore = before.length - 1
  let endAfter = after.length - 1
  while (endBefore >= start && endAfter >= start && before[endBefore] === after[endAfter]) {
    endBefore--
    endAfter--
  }

  const prefix: RawDiffOp[] = before.slice(0, start).map(text => ({ kind: 'equal', text }))
  const suffix: RawDiffOp[] = before.slice(endBefore + 1).map(text => ({ kind: 'equal', text }))
  const midBefore = before.slice(start, endBefore + 1)
  const midAfter = after.slice(start, endAfter + 1)

  if (!midBefore.length && !midAfter.length) {
    return [...prefix, ...suffix]
  }
  if (!midBefore.length) {
    return [...prefix, ...midAfter.map<RawDiffOp>(text => ({ kind: 'add', text })), ...suffix]
  }
  if (!midAfter.length) {
    return [...prefix, ...midBefore.map<RawDiffOp>(text => ({ kind: 'remove', text })), ...suffix]
  }

  const middle = midBefore.length * midAfter.length <= MAX_LCS_CELLS
    ? computeLcsOps(midBefore, midAfter)
    : computeAnchoredLinearOps(midBefore, midAfter)

  return [...prefix, ...middle, ...suffix]
}

function computeLcsOps(before: string[], after: string[]): RawDiffOp[] {
  const rows = before.length
  const cols = after.length
  const dp = new Uint16Array((rows + 1) * (cols + 1))
  const stride = cols + 1

  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      dp[i * stride + j] = before[i] === after[j]
        ? (dp[(i + 1) * stride + (j + 1)] ?? 0) + 1
        : Math.max(dp[(i + 1) * stride + j] ?? 0, dp[i * stride + (j + 1)] ?? 0)
    }
  }

  const ops: RawDiffOp[] = []
  let i = 0
  let j = 0
  while (i < rows && j < cols) {
    if (before[i] === after[j]) {
      ops.push({ kind: 'equal', text: before[i]! })
      i++
      j++
    } else if ((dp[(i + 1) * stride + j] ?? 0) >= (dp[i * stride + (j + 1)] ?? 0)) {
      ops.push({ kind: 'remove', text: before[i]! })
      i++
    } else {
      ops.push({ kind: 'add', text: after[j]! })
      j++
    }
  }
  while (i < rows) ops.push({ kind: 'remove', text: before[i++]! })
  while (j < cols) ops.push({ kind: 'add', text: after[j++]! })
  return ops
}

/**
 * 超长章节降级路径：在固定前瞻窗口内寻找相同段落锚点，保证线性时间复杂度。
 */
function computeAnchoredLinearOps(before: string[], after: string[]): RawDiffOp[] {
  const ops: RawDiffOp[] = []
  const windowSize = 12
  let i = 0
  let j = 0
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) {
      ops.push({ kind: 'equal', text: before[i]! })
      i++
      j++
      continue
    }
    let matchedAfter = -1
    for (let lookAhead = 1; lookAhead <= windowSize && j + lookAhead < after.length; lookAhead++) {
      if (before[i] === after[j + lookAhead]) {
        matchedAfter = j + lookAhead
        break
      }
    }
    if (matchedAfter !== -1) {
      while (j < matchedAfter) ops.push({ kind: 'add', text: after[j++]! })
      continue
    }
    let matchedBefore = -1
    for (let lookAhead = 1; lookAhead <= windowSize && i + lookAhead < before.length; lookAhead++) {
      if (before[i + lookAhead] === after[j]) {
        matchedBefore = i + lookAhead
        break
      }
    }
    if (matchedBefore !== -1) {
      while (i < matchedBefore) ops.push({ kind: 'remove', text: before[i++]! })
      continue
    }
    ops.push({ kind: 'remove', text: before[i++]! })
    ops.push({ kind: 'add', text: after[j++]! })
  }
  while (i < before.length) ops.push({ kind: 'remove', text: before[i++]! })
  while (j < after.length) ops.push({ kind: 'add', text: after[j++]! })
  return ops
}

function groupAndCollapseOps(ops: RawDiffOp[]): ChapterDiffSegment[] {
  const rawGroups: Array<{ kind: 'equal' | 'remove' | 'add', lines: string[] }> = []
  for (const op of ops) {
    const last = rawGroups[rawGroups.length - 1]
    if (last && last.kind === op.kind) {
      last.lines.push(op.text)
    } else {
      rawGroups.push({ kind: op.kind, lines: [op.text] })
    }
  }

  const hasChanges = rawGroups.some(group => group.kind !== 'equal')
  if (!hasChanges) {
    return rawGroups.map(group => ({ kind: 'unchanged', lines: group.lines }))
  }

  const segments: ChapterDiffSegment[] = []
  rawGroups.forEach((group, index) => {
    if (group.kind === 'remove') {
      segments.push({ kind: 'removed', lines: group.lines })
      return
    }
    if (group.kind === 'add') {
      segments.push({ kind: 'added', lines: group.lines })
      return
    }
    const isFirst = index === 0
    const isLast = index === rawGroups.length - 1
    const keepStart = isFirst ? 0 : CONTEXT_AROUND_CHANGE
    const keepEnd = isLast ? 0 : CONTEXT_AROUND_CHANGE
    if (group.lines.length <= keepStart + keepEnd + 1) {
      segments.push({ kind: 'unchanged', lines: group.lines })
      return
    }
    if (keepStart > 0) {
      segments.push({ kind: 'unchanged', lines: group.lines.slice(0, keepStart) })
    }
    segments.push({
      kind: 'collapsed',
      lines: group.lines.slice(keepStart, group.lines.length - keepEnd)
    })
    if (keepEnd > 0) {
      segments.push({ kind: 'unchanged', lines: group.lines.slice(group.lines.length - keepEnd) })
    }
  })

  return segments
}
