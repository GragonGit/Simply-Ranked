<template>
  <ListNotFound v-if="!list" />

  <div
    v-else
    class="images"
  >
    <header class="images__header">
      <UiButton
        :to="`/lists/${list.id}`"
        variant="ghost"
        size="sm"
        icon="lucide:arrow-left"
      >
        {{ $t('imagesPage.back') }}
      </UiButton>
      <h1>{{ $t('pages.images') }}</h1>
      <p class="images__list-title">
        {{ list.title }}
      </p>
      <p
        v-if="items.length > 0"
        :id="hintId"
        class="images__hint"
      >
        {{ $t('imagesPage.hint') }}
      </p>
    </header>

    <UiEmptyState
      v-if="items.length === 0"
      :title="$t('imagesPage.empty.title')"
      icon="lucide:image"
    >
      {{ $t('imagesPage.empty.text') }}
    </UiEmptyState>

    <template v-else>
      <ul class="images__grid">
        <UiCard
          v-for="item in items"
          :key="item.id"
          as="li"
          padding="sm"
          class="images__item"
        >
          <h2 class="images__name">
            {{ item.name }}
          </h2>
          <p
            v-if="broken.has(imageSource(item.image))"
            class="images__note"
          >
            {{ $t('imagePicker.broken') }}
          </p>
          <ImageSpotPicker
            v-else
            :key="imageSource(item.image)"
            :ref="picker => pickers.set(item.id, picker as Picker | null)"
            in-grid
            :name="item.name"
            :image="item.image"
            :described-by="hintId"
            @start="earlier.push({ id: item.id, spot: $event })"
            @move="lists.updateItem(id, item.id, { image: { ...item.image, position: $event } })"
            @broken="broken.add(imageSource(item.image))"
          />
        </UiCard>
      </ul>

      <UiButton
        v-if="earlier.length > 0"
        class="images__undo"
        icon="lucide:undo-2"
        aria-keyshortcuts="Control+Z Meta+Z"
        @mousedown.prevent
        @click="undo"
      >
        {{ $t('imagePicker.position.undo') }}
      </UiButton>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { ItemId } from '#engine'
import type { ImageSpotPicker } from '#components'
import type { Item, ItemImage } from '~/persistence/schema'
import type { ImageSpot } from '~/utils/imagePosition'
import { imageSource } from '~/utils/pickedImage'

type Picker = InstanceType<typeof ImageSpotPicker>

const { t } = useI18n()
const route = useRoute()
const lists = useListsStore()

const id = computed(() => String(route.params.id))
const list = computed(() => lists.list(id.value))
const items = computed(() => (list.value?.items ?? []).filter((item): item is Item & { image: ItemImage } => item.image !== undefined))
const hintId = useId()
const broken = reactive(new Set<string>())

useHead({ title: () => (list.value ? t('imagesPage.pageTitle', { title: list.value.title }) : t('listPage.notFound.title')) })

const pickers = new Map<ItemId, Picker | null>()
/** Where a spot was before each move, for Undo. */
const earlier = ref<{ id: ItemId, spot: ImageSpot }[]>([])

function undo() {
  const last = earlier.value.pop()
  // Another tab may have removed the image in the meantime.
  const picker = last && pickers.get(last.id)
  if (!picker) return
  picker.restore(last.spot)
  // Also scrolls there, to show what changed.
  picker.focus()
}

useShortcuts([{ key: 'z', command: true, run: undo }])
</script>

<style lang="sass" scoped>
.images
  display: grid
  gap: space(6)

  &__header
    display: grid
    gap: space(3)
    justify-items: start

  &__list-title
    font-size: font-size(sm)
    color: color(text-muted)
    overflow-wrap: anywhere

  &__hint
    max-width: token(width, prose)

  &__grid
    display: grid
    grid-template-columns: repeat(auto-fill, minmax(min(100%, token(width, card)), 1fr))
    gap: space(4)
    padding: 0
    margin: 0
    list-style: none

  &__item
    display: grid
    gap: space(3)
    align-content: start
    min-width: 0

  &__name
    font-size: font-size(md)
    overflow-wrap: anywhere

  &__note
    font-size: font-size(sm)
    color: color(text-muted)

  // Always in reach, however far down the page the last move was.
  &__undo
    position: sticky
    bottom: max(#{space(4)}, env(safe-area-inset-bottom))
    justify-self: center
    box-shadow: shadow(md)
</style>
