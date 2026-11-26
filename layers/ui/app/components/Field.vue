<template>
  <div class="ui-field">
    <label
      :for="controlId"
      class="ui-field__label"
    >
      {{ label }}<span
        v-if="required"
        class="ui-field__required"
        aria-hidden="true"
      > *</span>
    </label>
    <p
      v-if="hint"
      :id="hintId"
      class="ui-field__hint"
    >
      {{ hint }}
    </p>
    <slot v-bind="context" />
    <p
      :id="errorId"
      class="ui-field__error"
      aria-live="polite"
    >
      <template v-if="error">
        <UiIcon name="lucide:circle-alert" />
        {{ error }}
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  label: string
  /** Shown below the label and read out with the control. */
  hint?: string
  /** Marks the control as invalid and is announced when it appears. */
  error?: string
  required?: boolean
  /** Id of the control. Generated when left out. */
  id?: string
}>()

defineSlots<{
  /** The control. UiInput and UiTextarea wire themselves up; other controls can use the slot props. */
  default: (props: FieldContext) => unknown
}>()

const generatedId = useId()
const controlId = computed(() => props.id ?? generatedId)
const hintId = computed(() => `${controlId.value}-hint`)
const errorId = computed(() => `${controlId.value}-error`)

const context = computed<FieldContext>(() => ({
  id: controlId.value,
  describedBy: [props.hint && hintId.value, props.error && errorId.value].filter(Boolean).join(' ') || undefined,
  invalid: Boolean(props.error),
  required: props.required,
}))

provideFieldContext(context)
</script>

<style lang="sass" scoped>
.ui-field
  display: grid
  gap: space(2)

  &__label
    font-weight: font-weight(semibold)

  &__required
    color: color(danger-text)

  &__hint
    font-size: font-size(sm)
    color: color(text-muted)

  &__error
    display: flex
    gap: space(1)
    align-items: center
    font-size: font-size(sm)
    font-weight: font-weight(medium)
    color: color(danger-text)

    // Stays in the accessibility tree while empty, so screen readers announce the message when it appears.
    // The negative margin takes back the grid gap it would otherwise leave.
    &:empty
      margin-top: calc(#{space(2)} * -1)
</style>
