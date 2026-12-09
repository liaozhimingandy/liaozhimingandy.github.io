<script setup lang="ts">
import { computed, ref, useSlots } from 'vue'
type Row = any
type Column = { colKey: string; title?: string; width?: number | string; fixed?: string; ellipsis?: boolean }
const props = withDefaults(defineProps<{
  data?: Row[]
  columns?: Column[]
  rowKey?: string
  bordered?: boolean
  stripe?: boolean
  size?: 'small' | 'medium' | 'large'
  pagination?: false | { pageSize?: number; current?: number; showJumper?: boolean; showPageSize?: boolean }
  pageSize?: number
}>(), { data: () => [], columns: () => [], rowKey: 'id', bordered: true, stripe: false, size: 'medium' })
const slots = useSlots()
const page = ref(1)
const pageSize = computed(() => props.pagination ? (props.pagination.pageSize ?? 20) : (props.pageSize ?? Math.max(1, props.data.length)))
const totalPages = computed(() => Math.max(1, Math.ceil(props.data.length / pageSize.value)))
const pagedData = computed(() => {
  if (props.pagination === false) return props.data
  const start = (page.value - 1) * pageSize.value
  return props.data.slice(start, start + pageSize.value)
})
function hasSlot(key: string): boolean {
  return Boolean(slots[key])
}
function cellValue(row: Row, col: Column): unknown {
  return row[col.colKey]
}
function widthOf(col: Column): string | undefined {
  if (!col.width) return undefined
  return typeof col.width === 'number' ? `${col.width}px` : col.width
}
</script>

<template>
  <div>
    <div class="m3-table-wrap" :class="{ '!border-0': !bordered }">
      <table class="m3-table" :class="{ 'm3-table--stripe': stripe }">
        <thead>
          <tr>
            <th v-for="col in columns" :key="col.colKey" :style="{ width: widthOf(col) }">{{ col.title }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in pagedData" :key="row[rowKey] ?? index">
            <td v-for="col in columns" :key="col.colKey" :style="{ width: widthOf(col) }">
              <slot v-if="hasSlot(col.colKey)" :name="col.colKey" :row="row" :value="cellValue(row, col)" />
              <template v-else>{{ cellValue(row, col) }}</template>
            </td>
          </tr>
          <tr v-if="!pagedData.length">
            <td :colspan="columns.length || 1" class="m3-table__empty">暂无数据</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="pagination && totalPages > 1" class="m3-pagination">
      <button class="m3-pagination__page" type="button" :disabled="page <= 1" @click="page--">上一页</button>
      <button
        v-for="n in totalPages"
        :key="n"
        class="m3-pagination__page"
        type="button"
        :aria-current="page === n"
        @click="page = n"
      >{{ n }}</button>
      <button class="m3-pagination__page" type="button" :disabled="page >= totalPages" @click="page++">下一页</button>
    </div>
  </div>
</template>

