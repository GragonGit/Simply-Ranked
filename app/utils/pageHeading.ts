/** The page's heading, ready to take the focus. Screen readers then read it out, and Tab goes on from there. */
export function pageHeading(): HTMLElement | null {
  const heading = document.querySelector<HTMLElement>('main h1')
  heading?.setAttribute('tabindex', '-1')
  return heading
}
