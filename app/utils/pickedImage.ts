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
