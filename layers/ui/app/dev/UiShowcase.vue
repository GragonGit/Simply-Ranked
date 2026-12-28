<template>
  <main class="showcase">
    <header class="showcase__header">
      <h1>Design system</h1>
      <UiSegmentedControl
        v-model="preference"
        :label="`Theme (showing ${theme})`"
        :options="themeOptions"
        hide-label
      />
    </header>

    <section class="showcase__section">
      <h2>Forms</h2>
      <div class="showcase__form">
        <UiField
          label="Title"
          hint="Shown on the list card."
          required
        >
          <UiInput
            v-model="title"
            placeholder="Best pasta shapes"
            maxlength="80"
          />
        </UiField>
        <UiField
          label="Items"
          hint="One item per line. Optional: Name | Description"
          :error="duplicates.length ? `Duplicate names: ${duplicates.join(', ')}` : undefined"
        >
          <UiTextarea
            v-model="items"
            :rows="4"
            placeholder="Penne&#10;Fusilli | The spiral one"
          />
        </UiField>
        <UiField
          label="Image URL"
          error="Use a link that starts with http:// or https://"
        >
          <UiInput
            model-value="ftp://example.com/cat.png"
            type="url"
          />
        </UiField>
        <UiField label="Disabled">
          <UiInput
            model-value="Can't touch this"
            disabled
          />
        </UiField>
        <UiSegmentedControl
          v-model="language"
          label="Language"
          :options="languageOptions"
        />
        <UiFileDrop
          label="Drop a .txt or .csv file, or click to choose one"
          hint="One item per line"
          accept=".txt,.csv"
          @select="files => dropMessage = `Selected: ${files.map(file => file.name).join(', ')}`"
          @reject="files => dropMessage = `Not a .txt or .csv file: ${files.map(file => file.name).join(', ')}`"
        />
        <p
          v-if="dropMessage"
          class="showcase__muted"
        >
          {{ dropMessage }}
        </p>
      </div>
    </section>

    <section class="showcase__section">
      <h2>Toggle button</h2>
      <div class="showcase__row">
        <UiButton
          icon="lucide:fullscreen"
          :aria-pressed="toggled"
          @click="toggled = !toggled"
        >
          Full images
        </UiButton>
      </div>
    </section>

    <section class="showcase__section">
      <h2>Dialogs</h2>
      <div class="showcase__row">
        <UiDialog
          v-model:open="editDialogOpen"
          title="Edit list"
          description="Change the title shown on the list card."
          close-label="Close"
        >
          <template #trigger>
            <UiButton icon="lucide:pencil">
              Edit list
            </UiButton>
          </template>
          <UiField label="Title">
            <UiInput v-model="title" />
          </UiField>
          <template #footer>
            <UiButton
              variant="primary"
              @click="editDialogOpen = false"
            >
              Close
            </UiButton>
          </template>
        </UiDialog>
        <UiDialog
          v-model:open="longDialogOpen"
          title="A long read"
          close-label="Close"
          size="lg"
        >
          <p
            v-for="paragraph in 12"
            :key="paragraph"
            class="showcase__paragraph"
          >
            Paragraph {{ paragraph }}: the body scrolls when the content is taller than the screen, while the
            title and footer stay in place.
          </p>
          <template #footer>
            <UiButton @click="longDialogOpen = false">
              Done
            </UiButton>
          </template>
        </UiDialog>
        <UiButton @click="longDialogOpen = true">
          Open from code
        </UiButton>
        <UiButton @click="askConfirm('primary')">
          Confirm
        </UiButton>
        <UiButton
          variant="danger"
          icon="lucide:trash-2"
          @click="askConfirm('danger')"
        >
          Delete
        </UiButton>
        <span
          v-if="confirmResult"
          class="showcase__muted"
        >{{ confirmResult }}</span>
      </div>
      <UiConfirmDialog />
    </section>

    <section class="showcase__section">
      <h2>Buttons</h2>
      <div
        v-for="variant in buttonVariants"
        :key="variant"
        class="showcase__row"
      >
        <UiButton
          v-for="size in sizes"
          :key="size"
          :variant="variant"
          :size="size"
          icon="lucide:trophy"
        >
          {{ variant }} {{ size }}
        </UiButton>
        <UiButton
          :variant="variant"
          disabled
        >
          Disabled
        </UiButton>
        <UiButton
          :variant="variant"
          loading
        >
          Saving
        </UiButton>
        <UiIconButton
          :variant="variant"
          icon="lucide:settings"
          label="Settings"
        />
      </div>
      <div class="showcase__row">
        <UiButton
          to="/"
          trailing-icon="lucide:arrow-right"
        >
          Link to the start page
        </UiButton>
        <UiIconButton
          v-for="size in sizes"
          :key="size"
          :size="size"
          icon="lucide:x"
          label="Close"
        />
      </div>
    </section>

    <section class="showcase__section">
      <h2>Icons and spinners</h2>
      <div class="showcase__row">
        <UiIcon
          v-for="size in iconSizes"
          :key="size"
          name="lucide:trophy"
          :size="size"
        />
        <UiSpinner
          v-for="size in iconSizes"
          :key="size"
          :size="size"
          label="Loading"
        />
      </div>
    </section>

    <section class="showcase__section">
      <h2>Menus and tooltips</h2>
      <div class="showcase__row">
        <UiMenu :items="menuItems">
          <template #trigger>
            <UiIconButton
              icon="lucide:ellipsis-vertical"
              label="List actions"
              variant="secondary"
            />
          </template>
        </UiMenu>
        <UiMenu
          :items="menuItems"
          align="start"
        >
          <template #trigger>
            <UiButton trailing-icon="lucide:chevron-down">
              Actions
            </UiButton>
          </template>
        </UiMenu>
        <UiTooltip content="Tooltips work on any focusable element">
          <UiButton>Hover or focus me</UiButton>
        </UiTooltip>
        <span
          v-if="menuResult"
          class="showcase__muted"
        >Picked: {{ menuResult }}</span>
      </div>
    </section>

    <section class="showcase__section">
      <h2>Toasts</h2>
      <div class="showcase__row">
        <UiButton @click="showToast({ title: 'List saved', description: 'Best pasta shapes, 12 items' })">
          Neutral
        </UiButton>
        <UiButton
          icon="lucide:circle-check"
          @click="showToast({ title: 'Ranking complete', tone: 'success' })"
        >
          Success
        </UiButton>
        <UiButton
          icon="lucide:triangle-alert"
          @click="showToast({ title: 'Storage almost full', description: 'Export a backup to stay safe.', tone: 'warning' })"
        >
          Warning
        </UiButton>
        <UiButton
          icon="lucide:circle-alert"
          @click="showToast({ title: 'Couldn\'t save', description: 'The browser storage is full.', tone: 'danger' })"
        >
          Danger
        </UiButton>
        <UiButton
          icon="lucide:undo-2"
          @click="showToast({ title: 'Item deleted', action: { label: 'Undo', altText: 'Undo it from the history on the list page', onSelect: () => showToast({ title: 'Item restored', tone: 'success' }) } })"
        >
          With action
        </UiButton>
        <UiButton @click="showToast({ title: 'Stays until dismissed', duration: Infinity })">
          Sticky
        </UiButton>
        <UiButton
          variant="ghost"
          @click="dismissToasts()"
        >
          Dismiss all
        </UiButton>
      </div>
      <p class="showcase__muted">
        Hover or focus a toast to pause it. <UiKbd>F8</UiKbd> jumps to the toasts, <UiKbd>Esc</UiKbd> closes the focused one, and on touch you can swipe it away.
      </p>
      <UiToaster
        label="Notifications ({hotkey})"
        toast-label="Notification"
        close-label="Dismiss"
      />
    </section>

    <section class="showcase__section">
      <h2>Cards</h2>
      <div class="showcase__grid">
        <UiCard
          v-for="level in cardLevels"
          :key="level"
          :level="level"
        >
          {{ level }} card
        </UiCard>
        <UiCard interactive>
          Interactive card (hover me)
        </UiCard>
      </div>
    </section>

    <section class="showcase__section">
      <h2>Badges and keys</h2>
      <div class="showcase__row">
        <UiBadge>Neutral</UiBadge>
        <UiBadge
          tone="accent"
          icon="lucide:sparkles"
        >
          New
        </UiBadge>
        <UiBadge
          tone="warning"
          icon="lucide:swords"
        >
          In progress
        </UiBadge>
        <UiBadge
          tone="success"
          icon="lucide:circle-check"
        >
          Ranked
        </UiBadge>
        <UiBadge
          tone="danger"
          icon="lucide:triangle-alert"
        >
          Conflict
        </UiBadge>
      </div>
      <p class="showcase__row">
        Pick with <UiKbd>←</UiKbd> <UiKbd>→</UiKbd>, skip with <UiKbd>Space</UiKbd>, undo with <UiKbd>Ctrl</UiKbd> + <UiKbd>Z</UiKbd>
      </p>
    </section>

    <section class="showcase__section">
      <h2>Progress</h2>
      <UiProgress
        :value="progress"
        :max="25"
        label="Ranking progress"
        :value-text="`${progress} of about 25 duels`"
      />
      <div class="showcase__row">
        <UiButton
          size="sm"
          @click="progress = Math.max(progress - 5, 0)"
        >
          −5
        </UiButton>
        <UiButton
          size="sm"
          @click="progress = Math.min(progress + 5, 25)"
        >
          +5
        </UiButton>
        <span class="showcase__muted">{{ progress }} of about 25 duels</span>
      </div>
    </section>

    <section class="showcase__section">
      <h2>Notices</h2>
      <UiNotice
        v-for="tone in (['accent', 'warning'] as const)"
        :key="tone"
        :tone="tone"
        icon="lucide:triangle-alert"
        :title="`A notice in ${tone}`"
      >
        <p>It stays on the page as long as it applies.</p>
        <template #actions>
          <UiButton size="sm">
            Later
          </UiButton>
          <UiButton
            size="sm"
            variant="primary"
          >
            Do it now
          </UiButton>
        </template>
      </UiNotice>
    </section>

    <section class="showcase__section">
      <h2>Empty state</h2>
      <UiCard>
        <UiEmptyState
          icon="lucide:list-plus"
          title="No lists yet"
          heading-tag="h3"
        >
          Create a list of anything you'd like to rank: shows, songs, snacks.
          <template #actions>
            <UiButton
              variant="primary"
              icon="lucide:plus"
            >
              Create a list
            </UiButton>
          </template>
        </UiEmptyState>
      </UiCard>
    </section>

    <section class="showcase__section">
      <h2>Colors</h2>
      <ul class="showcase__grid">
        <li
          v-for="name in tokens.color"
          :key="name"
          class="showcase__swatch"
        >
          <span
            class="showcase__chip"
            :style="{ background: `var(${name})` }"
          />
          <code>{{ name }}</code>
        </li>
      </ul>
    </section>

    <section class="showcase__section">
      <h2>Type</h2>
      <p
        v-for="name in tokens['font-size']"
        :key="name"
        :style="{ fontSize: `var(${name})` }"
      >
        Rank anything, one duel at a time <code class="showcase__muted">{{ name }}</code>
      </p>
    </section>

    <section class="showcase__section">
      <h2>Spacing</h2>
      <div
        v-for="name in tokens.space"
        :key="name"
        class="showcase__space"
      >
        <span
          class="showcase__bar"
          :style="{ width: `var(${name})` }"
        />
        <code>{{ name }}</code>
      </div>
    </section>

    <section class="showcase__section">
      <h2>Radii and shadows</h2>
      <ul class="showcase__grid">
        <li
          v-for="name in tokens.radius"
          :key="name"
          class="showcase__box"
          :style="{ borderRadius: `var(${name})` }"
        >
          <code>{{ name }}</code>
        </li>
        <li
          v-for="name in tokens.shadow"
          :key="name"
          class="showcase__box"
          :style="{ boxShadow: `var(${name})` }"
        >
          <code>{{ name }}</code>
        </li>
      </ul>
    </section>
  </main>
</template>

<script setup lang="ts">
// Development-only preview of the design system at /dev/ui (registered in layers/ui/nuxt.config.ts).
// It's a tool for development, not part of the app, so its strings aren't translated.
import type { ThemePreference } from '../composables/useTheme'

// Standalone: the design system doesn't depend on the app's layout.
definePageMeta({ layout: false })

const { preference, theme } = useTheme()

const buttonVariants = ['primary', 'secondary', 'ghost', 'danger', 'danger-ghost'] as const
const sizes = ['sm', 'md', 'lg'] as const
const iconSizes = ['sm', 'md', 'lg', 'xl'] as const
const cardLevels = ['base', 'raised', 'sunken'] as const

const progress = ref(10)

const { show: showToast, dismiss: dismissToasts } = useToast()

const menuResult = ref('')
const pick = (label: string) => () => (menuResult.value = label)
const menuItems: UiMenuItem[] = [
  { label: 'Open', icon: 'lucide:arrow-right', onSelect: pick('Open') },
  { label: 'Continue', icon: 'lucide:swords', onSelect: pick('Continue') },
  { label: 'Duplicate', icon: 'lucide:copy', onSelect: pick('Duplicate') },
  { label: 'Export', icon: 'lucide:download', disabled: true, onSelect: pick('Export') },
  { separator: true },
  { label: 'Delete', icon: 'lucide:trash-2', tone: 'danger', onSelect: pick('Delete') },
]

const themeOptions: { value: ThemePreference, label: string, icon: string }[] = [
  { value: 'dark', label: 'Dark', icon: 'lucide:moon' },
  { value: 'light', label: 'Light', icon: 'lucide:sun' },
  { value: 'auto', label: 'System', icon: 'lucide:monitor' },
]

const title = ref('')
const items = ref('Penne\nFusilli | The spiral one\npenne')
const duplicates = computed(() => {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const line of items.value.split('\n')) {
    const name = line.split('|')[0]?.trim().toLowerCase()
    if (!name) continue
    if (seen.has(name)) repeated.add(name)
    seen.add(name)
  }
  return [...repeated]
})

const language = ref<'en' | 'de'>('en')
const languageOptions = [
  { value: 'en' as const, label: 'English' },
  { value: 'de' as const, label: 'Deutsch' },
]

const dropMessage = ref('')

const editDialogOpen = ref(false)
const toggled = ref(false)
const longDialogOpen = ref(false)
const confirm = useConfirm()
const confirmResult = ref('')

async function askConfirm(tone: 'primary' | 'danger') {
  const confirmed = await confirm(tone === 'danger'
    ? { title: 'Delete "Best pasta shapes"?', description: 'The list and its ranking are gone for good.', confirmLabel: 'Delete', cancelLabel: 'Keep', tone }
    : { title: 'Start over?', description: 'Your current ranking stays visible for comparison.', confirmLabel: 'Start over', cancelLabel: 'Cancel', tone })
  confirmResult.value = confirmed ? 'Confirmed' : 'Cancelled'
}

type TokenGroup = 'color' | 'shadow' | 'space' | 'radius' | 'font-size'

// Read from the stylesheet, so the page always shows exactly what _tokens.sass defines.
const tokens = ref<Record<TokenGroup, string[]>>({ 'color': [], 'shadow': [], 'space': [], 'radius': [], 'font-size': [] })

onMounted(() => {
  tokens.value = readTokens()
})

function readTokens() {
  const groups: Record<TokenGroup, Set<string>> = { 'color': new Set(), 'shadow': new Set(), 'space': new Set(), 'radius': new Set(), 'font-size': new Set() }
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of readRules(sheet)) {
      if (!(rule instanceof CSSStyleRule) || rule.selectorText !== ':root') continue
      for (const property of Array.from(rule.style)) {
        const group = /^--sr-(color|shadow|space|radius|font-size)-/.exec(property)?.[1] as TokenGroup | undefined
        if (group) groups[group].add(property)
      }
    }
  }
  return {
    'color': [...groups.color],
    'shadow': [...groups.shadow],
    'space': [...groups.space],
    'radius': [...groups.radius],
    'font-size': [...groups['font-size']],
  }
}

// Stylesheets from other origins (e.g. injected by browser extensions) can't be read.
function readRules(sheet: CSSStyleSheet): CSSRule[] {
  try {
    return Array.from(sheet.cssRules)
  }
  catch {
    return []
  }
}
</script>

<style lang="sass" scoped>
.showcase
  display: grid
  gap: space(10)
  max-width: token(width, page)
  padding: space(6)
  margin-inline: auto

  @include bp-up(md)
    padding: space(10)

  &__header
    display: flex
    flex-wrap: wrap
    gap: space(4)
    align-items: center
    justify-content: space-between

  &__form
    display: grid
    gap: space(6)
    max-width: token(width, content)

  &__section
    display: grid
    gap: space(4)

  &__row
    display: flex
    flex-wrap: wrap
    gap: space(3)
    align-items: center

  &__paragraph + &__paragraph
    margin-top: space(3)

  &__muted
    font-size: font-size(sm)
    color: color(text-muted)

  &__grid
    display: grid
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr))
    gap: space(4)
    padding: 0
    list-style: none

  &__swatch
    @include surface

    display: grid
    gap: space(2)
    padding: space(2)
    font-size: font-size(xs)

  &__chip
    height: space(12)
    border: border-width(thin) solid color(border)
    border-radius: radius(md)

  &__space
    display: flex
    gap: space(4)
    align-items: center
    font-size: font-size(xs)

  &__bar
    height: space(4)
    background: color(accent)
    border-radius: radius(sm)

  &__box
    @include surface(raised)

    display: grid
    place-items: center
    min-height: space(20)
    font-size: font-size(xs)
</style>
