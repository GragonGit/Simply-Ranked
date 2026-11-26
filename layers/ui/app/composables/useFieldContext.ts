import type { ComputedRef, InjectionKey } from 'vue'

/** What a UiField tells the control inside it. */
export interface FieldContext {
  id: string
  /** Ids of the hint and error, for `aria-describedby`. */
  describedBy: string | undefined
  invalid: boolean
  required: boolean
}

const FIELD_CONTEXT: InjectionKey<ComputedRef<FieldContext>> = Symbol('ui-field')

export function provideFieldContext(context: ComputedRef<FieldContext>) {
  provide(FIELD_CONTEXT, context)
}

/** The surrounding UiField's ids and state, or `undefined` outside a field. */
export function useFieldContext() {
  const context = inject(FIELD_CONTEXT, undefined)
  return computed(() => context?.value)
}
