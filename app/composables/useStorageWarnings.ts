/**
 * Says so when the lists can't be saved, e.g. because the storage is full (docs/DESIGN.md §5.3). The
 * toast stays until saving works again or it's dismissed.
 */
export function useStorageWarnings() {
  const { t } = useI18n()
  const lists = useListsStore()
  const toast = useToast()
  const { exportBackup } = useExport()
  let shown: string | undefined

  watch(() => lists.writeProblem, (problem) => {
    if (shown) toast.dismiss(shown)
    shown = undefined
    if (!problem) return
    shown = toast.show({
      title: t(`storage.${problem}.title`),
      description: t(`storage.${problem}.text`),
      tone: 'danger',
      duration: Infinity,
      action: { label: t('storage.backup'), altText: t('storage.backupAlt'), onSelect: () => void exportBackup() },
    })
  })
}
