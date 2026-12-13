<template>
  <UiEmptyState
    v-if="!list"
    :title="$t('listPage.notFound.title')"
    icon="lucide:search-x"
    heading-tag="h1"
  >
    {{ $t('listPage.notFound.text') }}
    <template #actions>
      <UiButton
        to="/"
        variant="primary"
        icon="lucide:house"
      >
        {{ $t('notFound.home') }}
      </UiButton>
    </template>
  </UiEmptyState>

  <div
    v-else
    class="list-page"
  >
    <header class="list-page__header">
      <div class="list-page__heading">
        <h1 class="list-page__title">
          {{ list.title }}
        </h1>
        <UiIconButton
          icon="lucide:pencil"
          :label="$t('listPage.edit')"
          size="sm"
          @click="editing = true"
        />
      </div>
      <p
        v-if="list.description"
        class="list-page__description"
      >
        {{ list.description }}
      </p>
      <div class="list-page__meta">
        <span>{{ $t('lists.items', list.items.length) }}</span>
        <ListStatusBadge :status="analysis!.status" />
      </div>
      <div
        v-if="analysis!.status === 'in-progress'"
        class="list-page__progress"
      >
        <UiProgress
          :value="Math.round(analysis!.progress * 100)"
          :label="$t('lists.progress')"
          :value-text="duelsLeft"
        />
        <span aria-hidden="true">{{ duelsLeft }}</span>
      </div>
    </header>

    <div class="list-page__toolbar">
      <div class="list-page__actions">
        <UiButton
          v-if="primary"
          :to="primary.to"
          variant="primary"
          :icon="primary.icon"
        >
          {{ primary.label }}
        </UiButton>
        <UiButton
          ref="addButton"
          :variant="primary ? 'secondary' : 'primary'"
          icon="lucide:plus"
          @click="adding = true"
        >
          {{ $t('listPage.addItems') }}
        </UiButton>
        <UiButton
          v-if="list.log.length > 0"
          :to="`${path}/history`"
          icon="lucide:history"
        >
          {{ $t('pages.history') }}
        </UiButton>
        <div class="list-page__more">
          <UiMenu :items="moreActions">
            <template #trigger>
              <UiIconButton
                icon="lucide:ellipsis"
                :label="$t('listPage.more')"
              />
            </template>
          </UiMenu>
        </div>
      </div>
      <p
        v-if="!primary"
        class="list-page__hint"
      >
        {{ $t('listPage.addAtLeast') }}
      </p>
    </div>

    <section
      class="list-page__items"
      :aria-labelledby="itemsHeadingId"
    >
      <h2 :id="itemsHeadingId">
        {{ $t('listPage.items') }}
      </h2>
      <p
        v-if="list.items.length === 0"
        class="list-page__hint"
      >
        {{ $t('listPage.noItems') }}
      </p>
      <!-- In the order they were entered. The ranking view (step 26) takes over once there are answers. -->
      <ul
        v-else
        ref="itemList"
        class="list-page__list"
      >
        <li
          v-for="item in list.items"
          :key="item.id"
          class="list-page__item"
        >
          <div class="list-page__avatar">
            <ItemAvatar
              :name="item.name"
              :image="item.image"
            />
          </div>
          <div class="list-page__text">
            <span class="list-page__name">{{ item.name }}</span>
            <span
              v-if="item.description"
              class="list-page__item-description"
            >{{ item.description }}</span>
          </div>
          <div class="list-page__item-actions">
            <UiIconButton
              icon="lucide:pencil"
              :label="$t('listPage.editItem', { name: item.name })"
              size="sm"
              @click="editItem(item.id)"
            />
          </div>
        </li>
      </ul>
    </section>

    <EditListDialog
      v-model:open="editing"
      :list="list"
    />
    <AddItemsDialog
      v-model:open="adding"
      :list="list"
    />
    <EditItemDialog
      v-model:open="itemDialogOpen"
      :list="list"
      :item-id="editingItemId"
      @deleted="focusAfterDelete"
    />
  </div>
</template>

<script setup lang="ts">
import type { ItemId } from '#engine'

const { t } = useI18n()
const route = useRoute()
const lists = useListsStore()
const { duplicateItems, remove } = useListActions()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.list(id.value))
const analysis = computed(() => (list.value ? lists.analysis(id.value) : undefined))
const path = computed(() => `/lists/${id.value}`)
const duelsLeft = computed(() => t('lists.duelsLeft', analysis.value?.remainingEstimate ?? 0))
const itemsHeadingId = useId()

const editing = ref(false)
const adding = ref(false)
const itemDialogOpen = ref(false)
const editingItemId = ref<ItemId | null>(null)

function editItem(itemId: ItemId) {
  editingItemId.value = itemId
  itemDialogOpen.value = true
}

const itemList = useTemplateRef<HTMLElement>('itemList')
const addButton = useTemplateRef<{ $el: HTMLElement }>('addButton')

/** To the edit button of the item that moved up into the deleted one's place, or the last one. */
function focusAfterDelete(index: number) {
  const buttons = [...itemList.value?.querySelectorAll<HTMLElement>('.list-page__item-actions button') ?? []]
  ;(buttons[Math.min(index, buttons.length - 1)] ?? addButton.value?.$el)?.focus()
}

useHead({ title: () => list.value?.title ?? t('listPage.notFound.title') })

/** Ranking needs two items. Until then, adding items is the main action (docs/DESIGN.md §3.4). */
const primary = computed(() => {
  if (!list.value || list.value.items.length < LIMITS.minItems) return null
  return {
    'new': { label: t('lists.start'), icon: 'lucide:swords', to: `${path.value}/duel` },
    'in-progress': { label: t('lists.continue'), icon: 'lucide:swords', to: `${path.value}/duel` },
    'ranked': { label: t('listPage.refine'), icon: 'lucide:sparkles', to: `${path.value}/duel?mode=refine` },
  }[analysis.value!.status]
})

const moreActions = computed((): UiMenuItem[] => {
  const current = list.value
  if (!current) return []
  return [
    { label: t('listPage.edit'), icon: 'lucide:pencil', onSelect: () => (editing.value = true) },
    { separator: true },
    ...duplicateItems(current, analysis.value!.status, copy => navigateTo(`/lists/${copy.id}`)),
    { separator: true },
    { label: t('lists.delete'), icon: 'lucide:trash-2', tone: 'danger', onSelect: () => remove(current, { before: () => navigateTo('/') }) },
  ]
})
</script>

<style lang="sass" scoped>
.list-page
  display: grid
  gap: space(6)
  max-width: token(width, content)
  margin-inline: auto

  &__header
    display: grid
    gap: space(3)

  &__heading
    display: flex
    gap: space(2)
    align-items: center

  &__title
    min-width: 0
    overflow-wrap: anywhere

  &__description
    color: color(text-muted)
    white-space: pre-line

  &__meta
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center
    font-size: font-size(sm)
    color: color(text-muted)

  &__progress
    display: grid
    gap: space(1)
    font-size: font-size(sm)
    color: color(text-subtle)

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(2)
    align-items: center

  // A wrapper of our own, see the note in ListCard.vue.
  &__more
    display: flex
    margin-inline-start: auto

  &__toolbar
    display: grid
    gap: space(2)

  &__hint
    font-size: font-size(sm)
    color: color(text-muted)

  &__items
    display: grid
    gap: space(3)

  &__list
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

  &__avatar
    flex: none
    width: space(10)
    height: space(10)
    overflow: hidden
    font-size: font-size(sm)
    border-radius: radius(sm)

  &__text
    display: grid
    flex: 1
    min-width: 0

  // A wrapper of our own, see the note in ListCard.vue.
  &__item-actions
    display: flex
    flex: none

  &__name
    font-weight: font-weight(semibold)
    overflow-wrap: anywhere

  &__item-description
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere
</style>
