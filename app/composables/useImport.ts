import type { AnswerEntry } from '#engine'
import { dataUrlToBlob } from '~/persistence/exchange'
import { newId } from '~/persistence/ids'
import { imageStore } from '~/persistence/images'
import type { ParsedImport } from '~/persistence/importFile'
import type { Item, ListId, RankingList } from '~/persistence/schema'

interface PendingList {
  readonly list: RankingList
  /** Copies get new image keys, so two lists never share an image. */
  readonly newImageKeys: boolean
}

/**
 * Imports exported files (docs/DESIGN.md §7.1). Every question (ID clash, conflicts) is asked before
 * anything is saved, so cancelling at any point leaves everything as it was.
 */
export function useImport() {
  const { t } = useI18n()
  const lists = useListsStore()
  const confirm = useConfirm()
  const choose = useChoice()
  const askConflict = useConflictDialog()
  const toast = useToast()

  async function read(file: Blob): Promise<{ parsed: ParsedImport, module: typeof import('~/persistence/importFile') } | null> {
    const module = await import('~/persistence/importFile')
    try {
      return { parsed: module.parseImport(await file.text()), module }
    }
    catch (error) {
      if (!(error instanceof module.ImportError)) throw error
      toast.show({ title: t('import.failed'), description: t(`import.problems.${error.problem}`), tone: 'danger' })
      return null
    }
  }

  /** Resolves every cycle in an imported list with the user. Null if they cancel. */
  async function resolveCycles(list: RankingList, findCycle: typeof import('~/persistence/importFile').findCycle): Promise<RankingList | null> {
    const itemNames = new Map(list.items.map(item => [item.id, item.name]))
    let current = list
    let allowAskAgain = true
    for (let cycle = findCycle(current); cycle; cycle = findCycle(current)) {
      const choice = await askConflict({ listId: list.id, cycle: cycle.cycle, suggestedDrop: cycle.suggestedDrop, allowAskAgain, itemNames })
      if (choice.kind === 'cancel') return null

      const steps = choice.kind === 'drop' ? [choice.step] : cycle.cycle
      const dropped = new Set(steps.flatMap(step => step.answers.map(answer => answer.id)))
      const fresh = choice.kind === 'ask-again'
        ? choice.answers.map((answer): AnswerEntry => ({ kind: 'answer', id: newId(), ...answer, source: 'duel', at: Date.now() }))
        : []
      current = { ...current, log: [...current.log.filter(entry => !dropped.has(entry.id)), ...fresh] }
      if (choice.kind === 'ask-again') allowAskAgain = false
    }
    return current
  }

  /** Asks every question for the lists. Null if the user cancels any of them. */
  async function prepare(parsed: ParsedImport, findCycle: typeof import('~/persistence/importFile').findCycle, askOnClash: boolean): Promise<PendingList[] | null> {
    const pending: PendingList[] = []
    for (const imported of parsed.lists) {
      let list = imported
      let newImageKeys = false
      if (askOnClash && lists.lists[imported.id]) {
        const choice = await choose({
          title: t('import.clashTitle', { title: imported.title }),
          description: t('import.clashText'),
          confirmLabel: t('import.replace'),
          alternativeLabel: t('import.asCopy'),
          cancelLabel: t('common.cancel'),
        })
        if (choice === 'cancel') return null
        if (choice === 'alternative') {
          list = { ...imported, id: newId(), title: t('home.copyTitle', { title: imported.title }).slice(0, LIMITS.titleLength) }
          newImageKeys = true
        }
      }
      const resolved = await resolveCycles(list, findCycle)
      if (!resolved) return null
      pending.push({ list: resolved, newImageKeys })
    }
    return pending
  }

  /** Puts the file's images into the image store. Images that are missing or unreadable are left off their items. */
  async function storeImages({ list, newImageKeys }: PendingList, images: ParsedImport['images']): Promise<RankingList> {
    let store: Awaited<ReturnType<typeof imageStore>> | null = null
    try {
      store = await imageStore()
    }
    catch {
      // Without IndexedDB the lists still come in, with monograms.
    }

    const items = await Promise.all(list.items.map(async (item): Promise<Item> => {
      if (item.image?.kind !== 'stored') return item
      const { image: _, ...withoutImage } = item
      const blob = images[item.image.key] && dataUrlToBlob(images[item.image.key]!)
      if (!store || !blob) return withoutImage
      try {
        const bitmap = await createImageBitmap(blob)
        const key = newImageKeys ? newId() : item.image.key
        await store.put({ key, blob, type: blob.type, width: bitmap.width, height: bitmap.height, bytes: blob.size, createdAt: Date.now() })
        bitmap.close()
        return { ...item, image: { kind: 'stored', key } }
      }
      catch {
        return withoutImage
      }
    }))
    return { ...list, items }
  }

  async function save(pending: readonly PendingList[], images: ParsedImport['images']) {
    const ready = await Promise.all(pending.map(entry => storeImages(entry, images)))
    ready.forEach(list => lists.putList(list))
    toast.show({ title: t('import.done', ready.length), tone: 'success' })
    return ready.map(list => list.id)
  }

  /** Adds the lists in a file. An ID that exists already asks to replace it or to import a copy. */
  async function importFile(file: Blob): Promise<ListId[]> {
    const result = await read(file)
    if (!result) return []
    const pending = await prepare(result.parsed, result.module.findCycle, true)
    return pending ? save(pending, result.parsed.images) : []
  }

  /** Restores a backup: merged with the lists here, or replacing all of them after a second question. */
  async function restoreBackup(file: Blob): Promise<ListId[]> {
    const result = await read(file)
    if (!result) return []
    const count = result.parsed.lists.length

    const mode = await choose({
      title: t('import.restoreTitle'),
      description: t('import.restoreText', count),
      confirmLabel: t('import.merge'),
      alternativeLabel: t('import.replaceAll'),
      cancelLabel: t('common.cancel'),
    })
    if (mode === 'cancel') return []
    if (mode === 'alternative') {
      const sure = await confirm({
        title: t('import.replaceAllTitle'),
        description: t('import.replaceAllText', count),
        confirmLabel: t('import.replaceAll'),
        cancelLabel: t('common.cancel'),
        tone: 'danger',
      })
      if (!sure) return []
    }

    const pending = await prepare(result.parsed, result.module.findCycle, mode === 'confirm')
    if (!pending) return []
    if (mode === 'alternative') {
      const kept = new Set(pending.map(entry => entry.list.id))
      lists.allLists.filter(list => !kept.has(list.id)).forEach(list => lists.deleteList(list.id))
    }
    return save(pending, result.parsed.images)
  }

  return { importFile, restoreBackup }
}
