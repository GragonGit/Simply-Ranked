<template>
  <ul class="item-list">
    <li
      v-for="item in items"
      :key="item.id"
      class="item-list__item"
    >
      <ItemAvatar
        :name="item.name"
        :image="item.image"
        size="sm"
      />
      <div class="item-list__text">
        <span class="item-list__name">{{ item.name }}</span>
        <span
          v-if="item.description"
          class="item-list__description"
        >{{ item.description }}</span>
      </div>
      <div class="item-list__actions">
        <UiIconButton
          icon="lucide:pencil"
          :label="$t('list.editItemNamed', { name: item.name })"
          size="sm"
          @click="emit('edit', item)"
        />
        <UiIconButton
          icon="lucide:trash-2"
          :label="$t('list.deleteItemNamed', { name: item.name })"
          size="sm"
          @click="emit('delete', item)"
        />
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { Item } from '~/persistence/schema'

defineProps<{ items: readonly Item[] }>()

const emit = defineEmits<{
  edit: [item: Item]
  delete: [item: Item]
}>()
</script>

<style lang="sass" scoped>
.item-list
  display: grid
  padding: 0
  list-style: none

  &__item
    display: flex
    gap: space(3)
    align-items: center
    padding-block: space(2)

    & + &
      border-top: border-width(thin) solid color(border)

  &__text
    display: grid
    flex: 1
    min-width: 0

  &__name
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere

  &__description
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

  &__actions
    display: flex
    flex-shrink: 0
</style>
