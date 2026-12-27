<script setup lang="ts">
import { computed, ref } from 'vue'
import { computeDiff } from '../lib/diff'
import { vModal } from '../lib/modal'
import type { Locale } from '../lib/i18n'

const props = defineProps<{
  input: string
  output: string
  title: string
  locale: Locale
  canApply: boolean
}>()
const emit = defineEmits<{
  close: []
  accept: [content: string, asCopy: boolean]
}>()
const en = computed(() => props.locale === 'en')
// Line comparisons can be quadratic. Large replies still have a full preview and export.
const rows = computed(() => {
  if (props.input.length + props.output.length > 200_000 ||
      props.input.split('\n', 2001).length + props.output.split('\n', 2001).length > 2000) return []
  return computeDiff(props.input, props.output).rows
})
const kept = ref(new Set<number>())
const result = computed(() => {
  if (!kept.value.size) return props.output
  return rows.value.flatMap((row, index) => {
    const useOriginal = kept.value.has(index)
    if ((useOriginal ? row.leftLine : row.rightLine) === null) return []
    return [useOriginal ? row.leftText : row.rightText]
  }).join('\n')
})
const valid = computed(() => {
  try { JSON.parse(result.value); return true } catch { return false }
})
</script>

<template>
  <dialog v-modal class="modal-backdrop" aria-labelledby="review-title" @cancel.prevent="emit('close')">
    <div class="modal-card" data-testid="repair-review">
      <header class="modal-header">
        <h3 id="review-title" class="modal-title">{{ en ? 'Review repair' : '检查修复结果' }} · {{ title }}</h3>
        <button class="ghost-btn xs" type="button" @click="emit('close')">{{ en ? 'Discard' : '放弃结果' }}</button>
      </header>
      <div class="modal-body">
        <p v-if="!canApply" role="status">{{ en ? 'Source changed or inactive. Open a copy to keep the result.' : '原标签已切换、关闭或修改。可以另开副本查看。' }}</p>
        <p v-if="rows.length">{{ en ? 'Checked lines use the repair. Uncheck to keep the original.' : '勾选采用修复，取消勾选保留该行原文。' }}</p>
        <div v-for="(row, i) in rows" :key="i">
          <label v-if="row.kind !== 'same'">
            <input type="checkbox" :checked="!kept.has(i)" @change="kept.has(i) ? kept.delete(i) : kept.add(i)" />
            <span>
              <code v-if="row.leftLine !== null" :class="{ chosen: kept.has(i) }">− {{ row.leftText }}</code>
              <code v-if="row.rightLine !== null" :class="{ chosen: !kept.has(i) }">+ {{ row.rightText }}</code>
            </span>
          </label>
          <code v-else>  {{ row.leftText }}</code>
        </div>
        <template v-if="!rows.length">
          <details><summary>{{ en ? 'Original' : '原文' }}</summary><code>{{ input }}</code></details>
          <strong>{{ en ? 'Repaired' : '修复后' }}</strong><code>{{ output }}</code>
        </template>
      </div>
      <footer>
        <span v-if="!valid" role="alert">{{ en ? 'Invalid JSON' : '所选结果无法解析' }}</span>
        <button type="button" class="pill-btn soft xs" :disabled="!valid" data-testid="review-copy" @click="emit('accept', result, true)">{{ en ? 'New tab' : '另开标签' }}</button>
        <button type="button" class="pill-btn primary xs" :disabled="!valid || !canApply" data-testid="review-apply" @click="emit('accept', result, false)">{{ en ? 'Apply' : '应用到原文' }}</button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
.modal-body { overflow: auto; padding: 14px; }
.modal-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
code { display: block; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; }
label { display: flex; align-items: baseline; gap: 8px; padding: 4px; border-bottom: 1px solid var(--border); cursor: pointer; }
label span { flex: 1; min-width: 0; }
.chosen { background: var(--accent-soft); color: var(--accent); }
footer { display: flex; align-items: center; gap: 10px; justify-content: flex-end; padding: 12px; flex-wrap: wrap; }
</style>
