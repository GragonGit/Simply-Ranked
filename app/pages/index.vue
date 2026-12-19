<template>
  <div class="home">
    <template v-if="lists.lists.length > 0">
      <div class="home__header">
        <h1>{{ $t('home.title') }}</h1>
        <div class="home__actions">
          <UiButton
            ref="importButton"
            icon="lucide:upload"
            :loading="busy"
            @click="pickFile"
          >
            {{ $t('import.button') }}
          </UiButton>
          <UiButton
            to="/lists/new"
            variant="primary"
            icon="lucide:plus"
          >
            {{ $t('pages.newList') }}
          </UiButton>
        </div>
      </div>

      <ul class="home__grid">
        <li
          v-for="list in lists.lists"
          :key="list.id"
        >
          <ListCard :list="list" />
        </li>
      </ul>
    </template>

    <template v-else>
      <UiEmptyState
        :title="$t('home.empty.title')"
        icon="lucide:trophy"
        heading-tag="h1"
      >
        {{ $t('home.empty.text') }}
        <template #actions>
          <UiButton
            to="/lists/new"
            variant="primary"
            icon="lucide:plus"
          >
            {{ $t('pages.newList') }}
          </UiButton>
          <UiButton
            ref="importButton"
            icon="lucide:upload"
            :loading="busy"
            @click="pickFile"
          >
            {{ $t('import.button') }}
          </UiButton>
        </template>
      </UiEmptyState>

      <section
        class="home__examples"
        aria-labelledby="home-examples"
      >
        <h2
          id="home-examples"
          class="home__examples-title"
        >
          {{ $t('home.examples') }}
        </h2>
        <div class="home__example-buttons">
          <UiButton
            v-for="example in EXAMPLES"
            :key="example"
            @click="createExample(example)"
          >
            {{ $t(`examples.${example}.title`) }}
          </UiButton>
        </div>
      </section>
    </template>

    <input
      ref="fileInput"
      type="file"
      accept=".json,application/json"
      hidden
      @change="onFile"
    >
    <ConflictDialog
      v-if="conflictList"
      :list="conflictList"
      :conflict="conflicts.conflict.value"
      :can-ask="conflicts.canAsk.value"
      imported
      :return-focus="() => importButton?.$el"
      @drop="conflicts.drop"
      @ask="conflicts.ask"
      @cancel="conflicts.cancel"
    />
    <ImportClashDialog
      :clash="clash"
      :return-focus="() => importButton?.$el"
      @replace="replace"
      @copy="copy"
      @cancel="cancel"
    />
  </div>
</template>

<script setup lang="ts">
// The example lists from docs/DESIGN.md §3.11, created in the language the app shows.
const EXAMPLES = ['seasons', 'pizza', 'fruits'] as const

const { t } = useI18n()
const lists = useListsStore()
const { importFile, busy, clash, replace, copy, cancel, conflicts, conflictList } = useImport()

const fileInput = useTemplateRef('fileInput')
const importButton = useTemplateRef<{ $el: HTMLElement }>('importButton')
const pickFile = () => fileInput.value?.click()

function onFile() {
  const file = fileInput.value?.files?.[0]
  // Cleared, so picking the same file again counts as a change.
  if (fileInput.value) fileInput.value.value = ''
  if (file) void importFile(file)
}

function createExample(example: typeof EXAMPLES[number]) {
  lists.createList({
    title: t(`examples.${example}.title`),
    description: t(`examples.${example}.description`),
    items: t(`examples.${example}.items`).split('\n').map(name => ({ name })),
  })
}
</script>

<style lang="sass" scoped>
.home
  display: grid
  gap: space(6)

  &__header
    display: flex
    flex-wrap: wrap
    gap: space(3)
    align-items: center
    justify-content: space-between

  &__actions
    display: flex
    flex-wrap: wrap
    gap: space(3)

  &__grid
    display: grid
    grid-template-columns: repeat(auto-fill, minmax(min(100%, token(width, card)), 1fr))
    gap: space(4)
    padding: 0
    margin: 0
    list-style: none

  &__examples
    display: grid
    justify-items: center
    gap: space(3)
    text-align: center

  &__examples-title
    font-size: font-size(md)
    font-weight: font-weight(semibold)
    color: color(text-muted)

  &__example-buttons
    display: flex
    flex-wrap: wrap
    gap: space(3)
    justify-content: center
</style>
