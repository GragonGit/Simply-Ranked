import { firstCycle } from '#engine'
import type { Settlement } from '~/composables/useConflicts'
import type { ImportFile, ImportProblem, ImportResult } from '~/persistence/import'
import { addImages, type NewImage } from '~/persistence/images'
import { createId } from '~/persistence/ids'
import { listIdOf } from '~/persistence/lists'
import type { LogEntry, RankingList } from '~/persistence/schema'

/** A list in the file that's already here, by its ID. */
export interface ImportClash {
  readonly here: RankingList
  readonly imported: RankingList
}

/** What a backup holds, for choosing how to restore it. */
export interface RestoreQuestion {
  readonly exportedAt: number
  readonly lists: number
  /** How many lists are here. */
  readonly here: number
}

type Choice = 'replace' | 'copy'
type Problem = ImportProblem | { kind: 'storage' } | { kind: 'single' } | { kind: 'not-included' }

export interface ImportOptions {
  /** The button that started it. Focus goes back there after each question, since they follow one another. */
  returnFocus: () => HTMLElement | null | undefined
}

/**
 * Imports a list file or a backup on Home, and restores a backup in Settings (docs/DESIGN.md §7.1). Its
 * questions are shown by <ImportDialogs>. Nothing is saved until every one is answered.
 */
export function useImport({ returnFocus }: ImportOptions) {
  const { t } = useI18n()
  const lists = useListsStore()
  const toast = useToast()
  const confirm = useConfirm()
  const { copyTitle } = useListActions()
  const conflicts = useConflicts()

  const busy = ref(false)
  const restoring = ref(false)
  const clash = question<ImportClash, Choice>()
  const restore = question<RestoreQuestion, 'merge' | 'replace'>()
  /** The list whose cycles the conflict dialog shows. It stays while the dialog fades out. */
  const conflictList = shallowRef<RankingList | null>(null)
  const previews: string[] = []

  async function importFile(file: File) {
    restoring.value = false
    const result = await read(file)
    if (!result.ok) return refuse(result.problem)
    const settled = await settle(result.file, true)
    if (!settled) return
    const saved = await store(settled)
    if (!saved) return refuse({ kind: 'storage' })
    for (const list of saved) lists.importList(list)

    if (saved.length === 1) {
      await navigateTo(`/lists/${saved[0]!.id}`)
      toast.show({ title: t('import.importedOne', { title: saved[0]!.title }), tone: 'success' })
    }
    else {
      toast.show({ title: t('import.imported', saved.length), tone: 'success' })
    }
  }

  async function restoreFile(file: File) {
    restoring.value = true
    const result = await read(file)
    if (!result.ok) return refuse(result.problem)
    if (result.file.kind !== 'backup') return refuse({ kind: 'single' })

    const here = lists.lists.length
    const mode = here > 0 ? await restore.ask({ exportedAt: result.file.exportedAt, lists: result.file.lists.length, here }) : 'merge'
    if (!mode) return
    if (mode === 'replace') {
      const confirmed = await confirm({
        title: t('restore.confirm.title'),
        description: t('restore.confirm.text', here),
        confirmLabel: t('restore.question.replace'),
        cancelLabel: t('common.cancel'),
        tone: 'danger',
        returnFocus,
      })
      if (!confirmed) return
    }

    // Replacing everything asks nothing about the lists that are here: they all go.
    const settled = await settle(result.file, mode === 'merge')
    if (!settled) return
    const saved = await store(settled)
    if (!saved) return refuse({ kind: 'storage' })
    if (mode === 'replace') await lists.replaceAll(saved)
    else for (const list of saved) lists.importList(list)

    await navigateTo('/')
    toast.show({ title: t('restore.restored', saved.length), tone: 'success' })
  }

  /** Brings back lists that can't be opened, and leaves the file's other lists alone (docs/DESIGN.md §5.4). */
  async function recoverFile(file: File) {
    restoring.value = true
    const result = await read(file)
    if (!result.ok) return refuse(result.problem)
    const damaged = new Set(lists.skipped.filter(({ reason }) => reason === 'damaged').map(({ key }) => listIdOf(key)))
    const found = result.file.lists.filter(list => damaged.has(list.id))
    if (found.length === 0) return refuse({ kind: 'not-included' })

    const settled = await settle({ ...result.file, lists: found }, false)
    if (!settled) return
    const saved = await store(settled)
    if (!saved) return refuse({ kind: 'storage' })
    for (const list of saved) lists.importList(list)
    toast.show({ title: t('restore.restored', saved.length), tone: 'success' })
  }

  async function read(file: File): Promise<ImportResult> {
    // Only while the file is read, which may take a moment for a big backup. A disabled button couldn't take the
    // focus back from a dialog.
    busy.value = true
    try {
      // Zod comes with it, and only someone who imports needs it.
      const { readImport } = await import('~/persistence/import')
      return await readImport(await file.text().catch(() => ''))
    }
    finally {
      busy.value = false
    }
  }

  /**
   * One list at a time: what to do with it if it's here, then its cycles. Resolves to the file as it should be
   * saved, with the choice for each list, or to null if it was cancelled.
   */
  async function settle(file: ImportFile, askClashes: boolean): Promise<{ file: ImportFile, choices: (Choice | null)[] } | null> {
    const choices: (Choice | null)[] = []
    const settled: RankingList[] = []
    for (const imported of file.lists) {
      const here = askClashes ? lists.list(imported.id) : undefined
      const choice = here ? await clash.ask({ here, imported }) : null
      if (here && !choice) return null
      const list = await settleCycles(imported, file.images)
      if (!list) return null
      choices.push(choice)
      settled.push(list)
    }
    return { file: { ...file, lists: settled }, choices }
  }

  /**
   * Asks about each cycle in the list's answers as the conflict dialog does (docs/DESIGN.md §3.7). Resolves to
   * the list without them, or to null if it was cancelled.
   */
  async function settleCycles(list: RankingList, images: ReadonlyMap<string, NewImage>): Promise<RankingList | null> {
    if (!firstCycle(list)) return list
    const settledLog = ({ dropping, fresh }: Settlement, at = Date.now()): LogEntry[] =>
      [...list.log.filter(entry => !dropping.includes(entry.id)), ...(fresh ?? []).map(entry => ({ ...entry, at }))]

    for (const url of previews.splice(0)) URL.revokeObjectURL(url)
    conflictList.value = { ...list, items: list.items.map((item) => {
      // Not stored yet, so "Ask me again" shows the uploads from the file.
      const { image } = item
      const upload = image?.kind === 'stored' ? images.get(image.key) : undefined
      if (!image || !upload) return item
      previews.push(URL.createObjectURL(upload.blob))
      return { ...item, image: { kind: 'url', url: previews.at(-1)!, position: image.position } }
    }) }
    const settlement = await conflicts.resolve(settlement => firstCycle({ order: list.order, log: settledLog(settlement) }) ?? { ok: true })
    return settlement && { ...list, log: settledLog(settlement), updatedAt: Date.now() }
  }

  /**
   * Stores the images, and resolves to the lists pointing at them, ready to save. The images come first, so no
   * list points at one that isn't stored. Null if there was no room for them.
   */
  async function store({ file: { lists: imported, images }, choices }: { file: ImportFile, choices: readonly (Choice | null)[] }): Promise<RankingList[] | null> {
    // A copy gets new image keys, like a duplicate (docs/DESIGN.md §6). Any other list keeps its keys if they're free.
    const wanted = imported.flatMap((list, index) => list.items.flatMap(item => (item.image?.kind === 'stored'
      ? [{ list: index, from: item.image.key, ...images.get(item.image.key)!, ...(choices[index] === 'copy' ? {} : { key: item.image.key }) }]
      : [])))
    let keys: string[]
    try {
      keys = await addImages(wanted)
    }
    catch {
      return null
    }
    const keyIn = (list: number, from: string) => keys[wanted.findIndex(image => image.list === list && image.from === from)]!

    const taken = new Set(imported.map(list => list.id))
    return imported.map((list, index) => {
      const copy = choices[index] === 'copy'
      const saved: RankingList = {
        ...list,
        ...(copy ? { id: createId(id => taken.has(id) || lists.list(id) !== undefined), title: copyTitle(list.title) } : {}),
        items: list.items.map(item => (item.image?.kind === 'stored' ? { ...item, image: { ...item.image, key: keyIn(index, item.image.key) } } : item)),
      }
      taken.add(saved.id)
      return saved
    })
  }

  function refuse(problem: Problem) {
    const list = 'list' in problem ? problem.list : undefined
    const reason = {
      'not-ours': () => t('import.problems.notOurs'),
      'newer': () => t('import.problems.newer'),
      'empty': () => t('import.problems.empty'),
      'damaged': () => (list === undefined ? t('import.problems.damaged') : t('import.problems.damagedList', { title: list })),
      'image': () => t('import.problems.image', { title: list }),
      'storage': () => t('import.problems.storage'),
      'single': () => t('restore.single'),
      'not-included': () => t('unreadable.notIncluded'),
    }[problem.kind]
    toast.show({ title: restoring.value ? t('restore.failed') : t('import.failed'), description: reason(), tone: 'danger' })
  }

  onScopeDispose(() => {
    for (const url of previews) URL.revokeObjectURL(url)
  })

  return {
    importFile,
    restoreFile,
    recoverFile,
    /** While a file is read. */
    busy: readonly(busy),
    clash,
    restore,
    conflicts,
    conflictList: shallowReadonly(conflictList),
    returnFocus,
    /** Cancel stops all of it, so it says what. */
    cancelLabel: computed(() => (restoring.value ? t('restore.cancel') : t('import.cancel'))),
  }
}

/** A question a dialog shows while `shown` is set. `ask` resolves to the answer, or to null if it was cancelled. */
function question<Asked, Answer>() {
  const shown = shallowRef<Asked | null>(null)
  let reply: (answer: Answer | null) => void = () => {}
  return {
    shown: shallowReadonly(shown),
    ask(next: Asked) {
      shown.value = next
      return new Promise<Answer | null>((resolve) => {
        reply = (answer) => {
          shown.value = null
          resolve(answer)
        }
      })
    },
    answer: (answer: Answer | null) => reply(answer),
  }
}
