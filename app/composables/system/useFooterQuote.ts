import { computed, onMounted, watch } from 'vue'
import { useState } from '#imports'
import { useSiteSettings } from './useSiteSettings'

/** 每次打开站点选择一句；换页、外壳重建与设置刷新时保留当前句子。 */
export function useFooterQuote() {
  const { settings } = useSiteSettings()
  const selectedText = useState<string | null>('footer-quote-text', () => null)
  const entries = computed(() => settings.value.quotes.enabled ? settings.value.quotes.entries : [])
  const quote = computed(() => entries.value.find(entry => entry.text === selectedText.value) ?? entries.value[0] ?? null)
  let mounted = false

  function nextQuote() {
    const alternatives = entries.value.filter(entry => entry.text !== quote.value?.text)
    const next = alternatives[Math.floor(Math.random() * alternatives.length)]
    if (next) selectedText.value = next.text
  }

  function ensureSelection() {
    if (!mounted || entries.value.some(entry => entry.text === selectedText.value)) return
    const entry = entries.value[Math.floor(Math.random() * entries.value.length)]
    if (entry) selectedText.value = entry.text
  }

  watch(entries, ensureSelection)
  onMounted(() => { mounted = true; ensureSelection() })

  return { quote, canChange: computed(() => entries.value.length > 1), nextQuote }
}
