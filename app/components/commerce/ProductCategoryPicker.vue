<script setup lang="ts">
/**
 * 商品分类选择：启用中的分类（最多两级，子分类写成「父 / 子」），外加「不分类」。
 *
 * <p>数据是店面的分类接口（只含启用的），任何一个启用分类都能选。商品当前挂着的分类已经停用、
 * 不在列表里时，提示「原分类已停用，请重新选择」并预选「不分类」——保存时就不会把一个停用分类原样写回去。</p>
 *
 * <p>分类没能加载时不动传进来的值：商品编辑是整体替换，这时改成「不分类」等于悄悄清掉商品的分类，
 * 所以选择框禁用、原值原样保留。</p>
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import UMdSelect from '../ui/UMdSelect.vue'
import { fetchStorefrontCategories } from '../../features/commerce/api/storefront'
import { childCategories, rootCategories, type ProductCategoryOption } from '../../features/commerce/model/storefront'

/** 选择框的一项（与 UMdSelect 的选项同形）。 */
interface CategoryChoice {
  value: string
  label: string
}

const props = withDefaults(defineProps<{
  /** 选中的分类 id；null 即「不分类」。 */
  modelValue: string | null
  disabled?: boolean
  testId?: string
}>(), {
  disabled: false,
  testId: 'product-category-picker'
})

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

/** UMdSelect 的取值是字符串：空串代表「不分类」。分类 id 是正整数字符串，不会与它撞上。 */
const NONE = ''

const categories = ref<ProductCategoryOption[] | null>(null)
const failed = ref(false)
/** 传进来时就挂着、却已不在启用列表里的分类：提示一次，直到用户自己选过。 */
const retiredId = ref<string | null>(null)

/** 顶层在前、各自的子分类紧随其后；父分类不在列表里的子分类（数据异常）按顶层排在最后，宁可多显示也不让它消失。 */
const options = computed<CategoryChoice[]>(() => {
  const list = categories.value ?? []
  const roots = rootCategories(list)
  const placed = new Set<string>()
  const ordered: CategoryChoice[] = []
  for (const root of roots) {
    ordered.push({ value: root.id, label: root.displayName })
    placed.add(root.id)
    for (const child of childCategories(list, root.id)) {
      ordered.push({ value: child.id, label: `${root.displayName} / ${child.displayName}` })
      placed.add(child.id)
    }
  }
  for (const orphan of list.filter((category) => !placed.has(category.id))) {
    ordered.push({ value: orphan.id, label: orphan.displayName })
  }
  return [{ value: NONE, label: t('merchant.products.category.none') }, ...ordered]
})

const selectValue = computed(() => props.modelValue ?? NONE)
const loading = computed(() => categories.value === null && !failed.value)

const supporting = computed(() => {
  if (loading.value) return t('merchant.products.category.loading')
  if (failed.value) return t('merchant.products.category.loadFailed')
  return t('merchant.products.category.hint')
})

/** 列表到手后（或外面换了值）对一遍：不在启用列表里的就提示并改成「不分类」。 */
function reconcile(value: string | null) {
  const list = categories.value
  if (!list || value === null) return
  if (list.some((category) => category.id === value)) return
  retiredId.value = value
  emit('update:modelValue', null)
}

watch(() => props.modelValue, reconcile)

function choose(value: string) {
  retiredId.value = null
  emit('update:modelValue', value === NONE ? null : value)
}

onMounted(async () => {
  try {
    categories.value = await fetchStorefrontCategories({ apiBase })
    reconcile(props.modelValue)
  } catch {
    // 全局错误钩子已提示；这里只是不让选择框改动原值
    failed.value = true
  }
})
</script>

<template>
  <div class="self-start space-y-1.5">
    <UMdSelect
      :model-value="selectValue"
      :options="options"
      :label="t('merchant.products.fields.category')"
      :supporting="supporting"
      :disabled="disabled || loading || failed"
      variant="outlined"
      :test-id="testId"
      @update:model-value="choose"
    />
    <p
      v-if="retiredId !== null && modelValue === null"
      :data-testid="`${testId}-retired`"
      role="status"
      class="text-xs text-[var(--md-sys-color-error)]"
    >
      {{ t('merchant.products.category.retired') }}
    </p>
  </div>
</template>
