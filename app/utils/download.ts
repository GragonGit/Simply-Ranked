/** Saves `content` as a file through the browser's download. */
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Late: Safari may still be reading the file a while after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
