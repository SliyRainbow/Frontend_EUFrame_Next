export const QUOTE_TONES = ['default', 'red', 'blue', 'green', 'purple', 'teal', 'yellow', 'pink'] as const
export type QuoteTone = typeof QUOTE_TONES[number]
export const HIDDEN_CONTENT_RULES = ['signin', 'reply', 'pass'] as const
export type HiddenContentRule = typeof HIDDEN_CONTENT_RULES[number]

export function isQuoteTone(value: string): value is QuoteTone {
  return (QUOTE_TONES as readonly string[]).includes(value)
}

export function isHiddenContentRule(value: string): value is HiddenContentRule {
  return (HIDDEN_CONTENT_RULES as readonly string[]).includes(value)
}
