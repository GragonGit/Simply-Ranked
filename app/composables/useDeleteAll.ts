/** <DeleteAllDialog> asks first, while `asking` is set. `proceed` then asks again and deletes. */
export function useDeleteAll({ returnFocus }: { returnFocus: () => HTMLElement | null | undefined }) {
  const i18n = useNuxtApp().$i18n
  const { t } = useI18n()
  const lists = useListsStore()
  const settings = useSettingsStore()
  const confirm = useConfirm()
  const toast = useToast()
  const asking = ref(false)

  async function proceed() {
    asking.value = false
    const confirmed = await confirm({
      title: t('deleteAll.confirm.title'),
      description: t('deleteAll.confirm.text'),
      confirmLabel: t('settings.storage.deleteAll'),
      cancelLabel: t('common.cancel'),
      tone: 'danger',
      returnFocus,
    })
    if (!confirmed) return

    // Changing the settings saves them, so this comes before deleting.
    await resetSettings()
    const imagesDeleted = await lists.deleteAll().then(() => true, () => false)
    await navigateTo('/')
    if (imagesDeleted) toast.show({ title: t('deleteAll.deleted'), tone: 'success' })
    else toast.show({ title: t('deleteAll.imagesFailed'), description: t('deleteAll.imagesFailedHint'), tone: 'danger' })
  }

  async function resetSettings() {
    await i18n.setLocale(pickLocale(undefined, navigator.languages, i18n.localeCodes.value, i18n.defaultLocale))
    // The settings plugin saves every language change as picked, so this waits for it and takes it back.
    await nextTick()
    settings.$patch({ locale: undefined, colorMode: 'dark' })
    await nextTick()
  }

  return { asking, proceed }
}
