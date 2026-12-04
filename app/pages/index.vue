<template>
  <div class="home">
    <header class="home__header">
      <h1>{{ $t('home.title') }}</h1>
      <div
        v-if="lists.allLists.length > 0"
        class="home__actions"
      >
        <FileButton
          accept=".json,application/json"
          icon="lucide:upload"
          icon-only-below="sm"
          @select="onImport"
        >
          {{ $t('import.button') }}
        </FileButton>
        <UiButton
          to="/lists/new"
          variant="primary"
          icon="lucide:plus"
        >
          {{ $t('home.newList') }}
        </UiButton>
      </div>
    </header>

    <BackupReminder />

    <ul
      v-if="lists.allLists.length > 0"
      class="home__grid"
    >
      <li
        v-for="list in lists.allLists"
        :key="list.id"
      >
        <ListCard :list="list" />
      </li>
    </ul>

    <template v-else>
      <UiEmptyState
        icon="lucide:trophy"
        :title="$t('home.empty.title')"
      >
        {{ $t('home.empty.text') }}
        <template #actions>
          <UiButton
            to="/lists/new"
            variant="primary"
            icon="lucide:plus"
          >
            {{ $t('home.newList') }}
          </UiButton>
          <FileButton
            accept=".json,application/json"
            icon="lucide:upload"
            @select="onImport"
          >
            {{ $t('import.button') }}
          </FileButton>
        </template>
      </UiEmptyState>

      <section class="home__examples">
        <p>{{ $t('home.empty.examples') }}</p>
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
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const lists = useListsStore()
const { importFile } = useImport()

async function onImport(file: File) {
  const ids = await importFile(file)
  if (ids.length === 1) await navigateTo(`/lists/${ids[0]}`)
}

// docs/DESIGN.md §3.11: created in the current language as normal lists, not translated later.
const EXAMPLES = ['seasons', 'pizza', 'fruits'] as const

function createExample(example: typeof EXAMPLES[number]) {
  const names = t(`examples.${example}.items`).split('\n')
  lists.createList({ title: t(`examples.${example}.title`) }, names.map(name => ({ name })))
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
    gap: space(2)

  &__grid
    display: grid
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr))
    gap: space(4)
    padding: 0
    list-style: none

  &__examples
    display: grid
    justify-items: center
    gap: space(3)
    color: color(text-muted)
    text-align: center

  &__example-buttons
    display: flex
    flex-wrap: wrap
    gap: space(2)
    justify-content: center
</style>
