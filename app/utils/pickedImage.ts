import type { ImagePosition, ItemImage } from '~/persistence/schema'
import type { ProcessedImage } from './images'

/** An image picked in the item dialog: processed, but only stored once the item is saved. */
export interface NewItemImage {
  readonly kind: 'new'
  readonly image: ProcessedImage
  /** An object URL of the processed image. */
  readonly preview: string
  readonly position: ImagePosition
}

export type PickedImage = ItemImage | NewItemImage

/** Tells images apart by what they show, whatever their position. */
export function imageSource(image: PickedImage | undefined): string {
  if (!image) return ''
  if (image.kind === 'stored') return `stored:${image.key}`
  return `src:${image.kind === 'url' ? image.url : image.preview}`
}
