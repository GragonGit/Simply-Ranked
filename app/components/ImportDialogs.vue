<template>
  <ConflictDialog
    v-if="importer.conflictList.value"
    :list="importer.conflictList.value"
    :conflict="importer.conflicts.conflict.value"
    :can-ask="importer.conflicts.canAsk.value"
    imported
    :cancel-label="importer.cancelLabel.value"
    :return-focus="importer.returnFocus"
    @drop="importer.conflicts.drop"
    @ask="importer.conflicts.ask"
    @cancel="importer.conflicts.cancel"
  />
  <ImportClashDialog
    :clash="importer.clash.shown.value"
    :cancel-label="importer.cancelLabel.value"
    :return-focus="importer.returnFocus"
    @replace="importer.clash.answer('replace')"
    @copy="importer.clash.answer('copy')"
    @cancel="importer.clash.answer(null)"
  />
  <RestoreDialog
    :question="importer.restore.shown.value"
    :return-focus="importer.returnFocus"
    @merge="importer.restore.answer('merge')"
    @replace="importer.restore.answer('replace')"
    @cancel="importer.restore.answer(null)"
  />
</template>

<script setup lang="ts">
// The questions an import or a restore asks (docs/DESIGN.md §7.1), for the page that started it.
defineProps<{
  importer: ReturnType<typeof useImport>
}>()
</script>
