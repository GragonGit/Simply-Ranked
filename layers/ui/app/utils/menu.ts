/** An entry in a UiMenu: an action, or a separator between groups of actions. */
export type UiMenuItem
  = | {
    label: string
    /** Full Iconify name, shown before the label. */
    icon?: string
    /** `danger` for actions that delete or can't be undone. */
    tone?: 'danger'
    disabled?: boolean
    onSelect: () => void
  }
  | { separator: true }
