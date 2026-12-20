/** Offers a new version of the app with a toast that stays until it's dismissed. Returns the function to offer one. */
export function useUpdateToast() {
  const { t } = useNuxtApp().$i18n
  const toast = useToast()
  let shown: string | undefined

  return (apply: () => void) => {
    if (shown) toast.dismiss(shown)
    shown = toast.show({
      title: t('update.ready'),
      description: t('update.kept'),
      duration: Infinity,
      action: { label: t('update.reload'), altText: t('update.reloadHint'), onSelect: apply },
    })
  }
}
