/** Says that changes aren't being saved, once, until saving works again (docs/DESIGN.md §5.3). */
export function useStorageFullToast() {
  const { t } = useI18n()
  const lists = useListsStore()
  const toast = useToast()
  let shown: string | undefined

  watch(() => lists.writeFailure !== null, (failing) => {
    if (shown) toast.dismiss(shown)
    shown = undefined
    if (!failing) return
    shown = toast.show({
      title: t('saving.failed'),
      description: lists.writeFailure?.full ? t('saving.full') : t('saving.refused'),
      tone: 'danger',
      duration: Infinity,
      action: { label: t('pages.settings'), altText: t('saving.settingsHint'), onSelect: () => navigateTo('/settings') },
    })
  }, { immediate: true })
}
