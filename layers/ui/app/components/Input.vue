<template>
  <input
    :id="id ?? field?.id"
    v-model="model"
    class="ui-input"
    :type="type"
    :aria-describedby="field?.describedBy"
    :aria-invalid="invalid || field?.invalid || undefined"
    :required="field?.required || undefined"
  >
</template>

<script setup lang="ts">
// Other attributes (placeholder, maxlength, disabled, autocomplete, …) go straight to the <input>.
const model = defineModel<string>({ default: '' })

withDefaults(defineProps<{
  type?: 'text' | 'url' | 'search' | 'email'
  /** Only needed outside a UiField, which provides the id itself. */
  id?: string
  invalid?: boolean
}>(), {
  type: 'text',
})

const field = useFieldContext()
</script>

<style lang="sass" scoped>
.ui-input
  @include control-box

  min-height: token(control-height, md)
  padding: 0 space(3)
</style>
