/** Moves the focus to the heading of every page opened after the first (docs/DESIGN.md §3.1). */
export function usePageFocus() {
  const router = useRouter()
  let shown = router.currentRoute.value.path

  onScopeDispose(useNuxtApp().hook('page:finish', () => {
    const { path } = router.currentRoute.value
    if (path === shown) return
    shown = path
    // Going back restores the scroll position, which focusing must not undo.
    pageHeading()?.focus({ preventScroll: true })
  }))
}
