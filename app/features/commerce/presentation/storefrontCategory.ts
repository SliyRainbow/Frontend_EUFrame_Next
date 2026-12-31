/** 类目图标仅影响展示，不参与类目归属或过滤规则。 */
const CATEGORY_ICONS: Readonly<Record<string, string>> = {
  'physical': 'i-lucide-package', 'accessories': 'i-lucide-gem', 'prints': 'i-lucide-image',
  'fashion-daily': 'i-lucide-shirt', 'trendy-toys': 'i-lucide-puzzle', 'books-creative': 'i-lucide-book-open',
  'tickets': 'i-lucide-ticket'
}

export function storefrontCategoryIcon(slug: string): string {
  return CATEGORY_ICONS[slug] ?? 'i-lucide-package'
}
