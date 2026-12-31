const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  '\'': '&#39;'
}

/** 文本放进 HTML（元素内容或带引号的属性值）之前转义：原样显示，不会被当成标签 */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, character => HTML_ENTITIES[character] ?? character)
}

const TRANSPORT_ENTITIES: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '\''
}

/** Decode HtmlEscapeUtil's transport encoding once for text nodes, never for innerHTML. */
export function decodeTransportText(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => TRANSPORT_ENTITIES[entity]!)
}
