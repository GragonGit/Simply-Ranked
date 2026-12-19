import type { Analysis } from '#engine'
import { exportFileName } from '~/persistence/export'
import type { RankingList } from '~/persistence/schema'

/** Copying and downloading a list's ranking as text, Markdown or CSV (docs/DESIGN.md §7.3). */
export function useRankingExport() {
  const { t } = useI18n()
  const toast = useToast()

  /** The ranking so far. While in progress it's provisional, and the items not placed yet follow. */
  function summary(list: RankingList, analysis: Analysis): RankingSummary {
    const byId = new Map(list.items.map(item => [item.id, item]))
    return {
      title: analysis.status === 'ranked' ? list.title : t('rankingExport.provisionalTitle', { title: list.title }),
      placed: analysis.chain.map(id => byId.get(id)!),
      unplaced: unplacedInOrder(analysis, list.items).map(({ item }) => item),
      unplacedHeading: t('rankingView.unplaced'),
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.show({ title: t('rankingExport.copied'), tone: 'success' })
    }
    catch {
      // E.g. the browser refused, or the page isn't served over HTTPS.
      toast.show({ title: t('rankingExport.copyFailed'), tone: 'danger' })
    }
  }

  function download(list: RankingList, analysis: Analysis, extension: string, content: string, type: string) {
    const tag = analysis.status === 'ranked' ? undefined : 'provisional'
    downloadFile(exportFileName(list.title, new Date(), extension, tag), content, `${type};charset=utf-8`)
  }

  /** The ranking's part of the list page's export menu. */
  function rankingItems(list: RankingList, analysis: Analysis): UiMenuItem[] {
    const ranking = () => summary(list, analysis)
    return [
      { label: t('rankingExport.copyText'), icon: 'lucide:copy', onSelect: () => copy(rankingText(ranking()).trimEnd()) },
      { label: t('rankingExport.copyMarkdown'), icon: 'lucide:clipboard-copy', onSelect: () => copy(rankingMarkdown(ranking()).trimEnd()) },
      { separator: true },
      { label: t('rankingExport.downloadText'), icon: 'lucide:file-text', onSelect: () => download(list, analysis, 'txt', rankingText(ranking()), 'text/plain') },
      { label: t('rankingExport.downloadMarkdown'), icon: 'lucide:file-code', onSelect: () => download(list, analysis, 'md', rankingMarkdown(ranking()), 'text/markdown') },
      { label: t('rankingExport.downloadCsv'), icon: 'lucide:file-spreadsheet', onSelect: () => download(list, analysis, 'csv', rankingCsv(ranking()), 'text/csv') },
    ]
  }

  return { rankingItems }
}
