import { estimateDuels } from '#engine'
import type { MaybeRefOrGetter } from 'vue'

/**
 * The bulk input for items, as on the create page and in "Add items": the text, what it parses to,
 * its problems and the duel estimate. `existingNames` and `chainSize` describe the list being added to.
 */
export function useBulkItems(options: { existingNames?: MaybeRefOrGetter<readonly string[]>, chainSize?: MaybeRefOrGetter<number> } = {}) {
  const text = ref('')
  const existing = computed(() => toValue(options.existingNames) ?? [])

  const items = computed(() => parseItemLines(text.value))
  const problems = computed(() => findProblems(items.value, existing.value))
  const estimate = computed(() => estimateDuels(items.value.length, toValue(options.chainSize) ?? 0))
  const valid = computed(() => items.value.length > 0
    && problems.value.duplicates.length === 0
    && problems.value.tooLong.length === 0
    && !problems.value.tooMany)

  function removeDuplicates() {
    text.value = removeDuplicateLines(text.value, existing.value)
  }

  /** Adds a dropped .txt or .csv file's lines below what is already there. */
  async function addFile(file: File) {
    const content = await file.text()
    const lines = file.name.toLowerCase().endsWith('.csv') ? csvToItemLines(content) : content.trim()
    text.value = text.value.trim() ? `${text.value.trimEnd()}\n${lines}` : lines
  }

  return { text, items, problems, estimate, valid, removeDuplicates, addFile }
}

export type BulkItems = ReturnType<typeof useBulkItems>
