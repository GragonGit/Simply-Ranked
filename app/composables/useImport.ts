import { firstCycle } from '#engine'
import type { Settlement } from '~/composables/useConflicts'
import type { ImportFile, ImportProblem, ImportResult } from '~/persistence/import'
import { addImages, type NewImage } from '~/persistence/images'
import { createId } from '~/persistence/ids'
import type { LogEntry, RankingList } from '~/persistence/schema'

/** A list in the file that's already here, by its ID. */
export interface ImportClash {
  readonly here: RankingList
  readonly imported: RankingList
}

type Choice = 'replace' | 'copy'

/**
 * Imports a list file or a backup (docs/DESIGN.md §7.1), together with an <ImportClashDialog> bound to
 * `clash`, `replace`, `copy` and `cancel`, and a <ConflictDialog> bound to `conflicts` and `conflictList`.
 * Nothing is saved until every clash and cycle is settled.
 */
export function useImport() {
  const { t } = useI18n()
  const lists = useListsStore()
  const toast = useToast()
  const { copyTitle } = useListActions()
  const conflicts = useConflicts()

  const busy = ref(false)
  const clash = shallowRef<ImportClash | null>(null)
  let reply: (choice: Choice | null) => void = () => {}
  /** The list whose cycles the conflict dialog shows. It stays while the dialog fades out. */
  const conflictList = shallowRef<RankingList | null>(null)
  const previews: string[] = []

  async function importFile(file: File) {
    // Only while the file is read, which may take a moment for a big backup. A disabled button couldn't take the
    // focus back from the dialog.
    busy.value = true
    let result: ImportResult
    try {
      // Zod comes with it, and only someone who imports needs it.
      const { readImport } = await import('~/persistence/import')
      result = await readImport(await file.text().catch(() => ''))
    }
    finally {
      busy.value = false
    }
    if (!result.ok) return refuse(result.problem)

    // One list at a time: what to do with it if it's here, then its cycles.
    const choices: (Choice | null)[] = []
    const settled: RankingList[] = []
    for (const imported of result.file.lists) {
      const here = lists.list(imported.id)
      const choice = here ? await ask({ here, imported }) : null
      if (here && !choice) return
      const list = await settleCycles(imported, result.file.images)
      if (!list) return
      choices.push(choice)
      settled.push(list)
    }

    const saved = await save({ ...result.file, lists: settled }, choices)
    if (!saved) return refuse({ kind: 'storage' })
    if (saved.length === 1) {
      await navigateTo(`/lists/${saved[0]!.id}`)
      toast.show({ title: t('import.importedOne', { title: saved[0]!.title }), tone: 'success' })
    }
    else {
      toast.show({ title: t('import.imported', saved.length), tone: 'success' })
    }
  }

  function ask(next: ImportClash) {
    clash.value = next
    return new Promise<Choice | null>((resolve) => {
      reply = (choice) => {
        clash.value = null
        resolve(choice)
      }
    })
  }

  /**
   * Asks about each cycle in the list's answers as the conflict dialog does (docs/DESIGN.md §3.7). Resolves to
   * the list without them, or to null if the import was cancelled.
   */
  async function settleCycles(list: RankingList, images: ReadonlyMap<string, NewImage>): Promise<RankingList | null> {
    if (!firstCycle(list)) return list
    const settledLog = ({ dropping, fresh }: Settlement, at = Date.now()): LogEntry[] =>
      [...list.log.filter(entry => !dropping.includes(entry.id)), ...(fresh ?? []).map(entry => ({ ...entry, at }))]

    for (const url of previews.splice(0)) URL.revokeObjectURL(url)
    conflictList.value = { ...list, items: list.items.map((item) => {
      // Not stored yet, so "Ask me again" shows the uploads from the file.
      const upload = item.image?.kind === 'stored' ? images.get(item.image.key) : undefined
      if (!upload) return item
      previews.push(URL.createObjectURL(upload.blob))
      return { ...item, image: { kind: 'url', url: previews.at(-1)! } }
    }) }
    const settlement = await conflicts.resolve(settlement => firstCycle({ order: list.order, log: settledLog(settlement) }) ?? { ok: true })
    return settlement && { ...list, log: settledLog(settlement), updatedAt: Date.now() }
  }

  /** The images first, so no list points at one that isn't stored. Null if there was no room for them. */
  async function save({ lists: imported, images }: ImportFile, choices: readonly (Choice | null)[]): Promise<RankingList[] | null> {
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
        items: list.items.map(item => (item.image?.kind === 'stored' ? { ...item, image: { kind: 'stored', key: keyIn(index, item.image.key) } } : item)),
      }
      taken.add(saved.id)
      lists.importList(saved)
      return saved
    })
  }

  function refuse(problem: ImportProblem | { kind: 'storage' }) {
    const list = 'list' in problem ? problem.list : undefined
    const reason = {
      'not-ours': () => t('import.problems.notOurs'),
      'newer': () => t('import.problems.newer'),
      'empty': () => t('import.problems.empty'),
      'damaged': () => (list === undefined ? t('import.problems.damaged') : t('import.problems.damagedList', { title: list })),
      'image': () => t('import.problems.image', { title: list }),
      'storage': () => t('import.problems.storage'),
    }[problem.kind]
    toast.show({ title: t('import.failed'), description: reason(), tone: 'danger' })
  }

  onScopeDispose(() => {
    for (const url of previews) URL.revokeObjectURL(url)
  })

  return {
    importFile,
    /** While a file is read. */
    busy: readonly(busy),
    clash: shallowReadonly(clash),
    replace: () => reply('replace'),
    copy: () => reply('copy'),
    cancel: () => reply(null),
    conflicts,
    conflictList: shallowReadonly(conflictList),
  }
}
