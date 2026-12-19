import type { ImportFile, ImportProblem, ImportResult } from '~/persistence/import'
import { addImages } from '~/persistence/images'
import { createId } from '~/persistence/ids'
import type { RankingList } from '~/persistence/schema'

/** A list in the file that's already here, by its ID. */
export interface ImportClash {
  readonly here: RankingList
  readonly imported: RankingList
}

type Choice = 'replace' | 'copy'

/**
 * Imports a list file or a backup (docs/DESIGN.md §7.1), together with an <ImportClashDialog> bound to
 * `clash`, `replace`, `copy` and `cancel`. Nothing is saved until every clash is settled.
 */
export function useImport() {
  const { t } = useI18n()
  const lists = useListsStore()
  const toast = useToast()
  const { copyTitle } = useListActions()

  const busy = ref(false)
  const clash = shallowRef<ImportClash | null>(null)
  let reply: (choice: Choice | null) => void = () => {}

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

    const choices: (Choice | null)[] = []
    for (const imported of result.file.lists) {
      const here = lists.list(imported.id)
      const choice = here ? await ask({ here, imported }) : null
      if (here && !choice) return
      choices.push(choice)
    }

    const saved = await save(result.file, choices)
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
      'cycle': () => t('import.problems.cycle', { title: list }),
      'image': () => t('import.problems.image', { title: list }),
      'storage': () => t('import.problems.storage'),
    }[problem.kind]
    toast.show({ title: t('import.failed'), description: reason(), tone: 'danger' })
  }

  return {
    importFile,
    /** While a file is read. */
    busy: readonly(busy),
    clash: shallowReadonly(clash),
    replace: () => reply('replace'),
    copy: () => reply('copy'),
    cancel: () => reply(null),
  }
}
