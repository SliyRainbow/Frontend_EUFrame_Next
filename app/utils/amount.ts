/**
 * 金额以十进制字符串传输。number 仅兼容既有端点及调用方，不能恢复已丢失的精度。
 */
export type ApiAmount = string | number | null | undefined

/**
 * 把线上金额归一成十进制字符串；null/非法输入返回 null。
 *
 * number 使用最短往返表示；精确性由接口的字符串契约保证。
 */
export function normalizeAmount(value: ApiAmount): string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : null
  }
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/** 展示人民币金额，补足分位而不经浮点转换或对异常精度静默舍入。 */
export function formatMoneyAmount(value: ApiAmount): string {
  const amount = normalizeAmount(value)
  const match = amount && /^(-?)(\d+)(?:\.(\d{1,2})0*)?$/.exec(amount)
  if (!match) return '—'
  const [, sign, integer, fraction = ''] = match
  return `${sign}${integer!.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`
}

/** 展示整数资产，不经 Number 转换；兼容记账接口附带的零小数位。 */
export function formatIntegerAmount(value: ApiAmount): string {
  const amount = normalizeAmount(value)
  const match = amount && /^(-?)(\d+)(?:\.0+)?$/.exec(amount)
  if (!match) return '—'
  const integer = match[2]!.replace(/^0+(?=\d)/, '')
  return `${match[1] && integer !== '0' ? '-' : ''}${integer}`
}

/**
 * 把金额精确转成 (整数值, 小数位数)；非法格式返回 null。
 * 只认最朴素的十进制写法（后端 BigDecimal 的序列化形态），不猜科学计数法。
 * number 仅兼容既有调用方；需要精确值的接口必须传十进制字符串。
 */
function toScaledInt(amount: string | number): { value: bigint; scale: number } | null {
  const text = typeof amount === 'number' ? (Number.isFinite(amount) ? String(amount) : '') : amount.trim()
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text)
  if (!match) return null
  const [, sign, intPart, fracPart = ''] = match
  return { value: BigInt(`${sign}${intPart}${fracPart}`), scale: fracPart.length }
}

function formatScaledInt(value: bigint, scale: number): string {
  const negative = value < 0n
  const digits = (negative ? -value : value).toString().padStart(scale + 1, '0')
  const intPart = scale === 0 ? digits : digits.slice(0, -scale)
  const fracPart = scale === 0 ? '' : `.${digits.slice(-scale)}`
  return `${negative ? '-' : ''}${intPart}${fracPart}`
}

/**
 * 金额求和：全部输入为 null 时返回 null（没有可加项，调用方据此决定显不显示）。
 * 有个别非法字符串时跳过它而不是整单算崩——一条脏数据不该抹掉整个合计。
 */
export function sumAmounts(amounts: (string | null)[]): string | null {
  let total = 0n
  let scale = 0
  let seen = false
  for (const amount of amounts) {
    if (amount === null) continue
    const parsed = toScaledInt(amount)
    if (!parsed) continue
    seen = true
    if (parsed.scale > scale) {
      total *= 10n ** BigInt(parsed.scale - scale)
      scale = parsed.scale
    }
    total += parsed.value * 10n ** BigInt(scale - parsed.scale)
  }
  return seen ? formatScaledInt(total, scale) : null
}

/** 金额是否为零（精确判断，不走 number——浮点会丢分，丢的就是钱）。 */
export function isZeroAmount(amount: string): boolean {
  const parsed = toScaledInt(amount)
  return parsed !== null && parsed.value === 0n
}

/**
 * 精确比较两个 BigDecimal 字符串：a<b → 负，相等 → 0，a>b → 正；非法输入返回 null。
 * 余额够不够付这类判断必须走它——`Number('0.10') >= Number('0.10')` 看着没事，
 * 但金额比较一旦走浮点，边界值（0.07 + 0.01 这类）迟早出鬼。
 */
export function compareAmounts(a: string, b: string): number | null {
  const pa = toScaledInt(a)
  const pb = toScaledInt(b)
  if (!pa || !pb) return null
  const scale = Math.max(pa.scale, pb.scale)
  const va = pa.value * 10n ** BigInt(scale - pa.scale)
  const vb = pb.value * 10n ** BigInt(scale - pb.scale)
  return va < vb ? -1 : va > vb ? 1 : 0
}

/** 精确减法 a − b（结果可为负）；非法输入返回 null。 */
export function subtractAmounts(a: string, b: string): string | null {
  const pa = toScaledInt(a)
  const pb = toScaledInt(b)
  if (!pa || !pb) return null
  const scale = Math.max(pa.scale, pb.scale)
  return formatScaledInt(pa.value * 10n ** BigInt(scale - pa.scale) - pb.value * 10n ** BigInt(scale - pb.scale), scale)
}

/** 单价 × 数量的精确乘法（BigInt 分）；非法金额或数量为 0 以下时返回 null。 */
export function multiplyAmount(amount: string, quantity: number): string | null {
  if (!Number.isInteger(quantity) || quantity < 0) return null
  const parsed = toScaledInt(amount)
  if (!parsed) return null
  return formatScaledInt(parsed.value * BigInt(quantity), parsed.scale)
}
