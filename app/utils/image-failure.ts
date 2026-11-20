import type { ObjectDirective } from 'vue'

type FailureCallback = (source: string) => void
interface ImageState {
  onFailure: FailureCallback
  onError: () => void
  reportedSource: string
}
const states = new WeakMap<HTMLImageElement, ImageState>()

function reportFailure(image: HTMLImageElement, state: ImageState) {
  const source = image.getAttribute('src') ?? ''
  if (!source || state.reportedSource === source) return
  state.reportedSource = source
  state.onFailure(source)
}

function inspectCompletedImage(image: HTMLImageElement, state: ImageState) {
  // SSR images can finish before hydration attaches an error listener.
  if (image.currentSrc && image.complete && !image.naturalWidth) reportFailure(image, state)
}

/** Handles live errors and failures that completed before Vue mounted. */
export const vImageFailure: ObjectDirective<HTMLImageElement, FailureCallback> = {
  getSSRProps: () => ({}),
  mounted(image, binding) {
    const state: ImageState = {
      onFailure: binding.value,
      reportedSource: '',
      onError: () => reportFailure(image, state)
    }
    states.set(image, state)
    image.addEventListener('error', state.onError)
    inspectCompletedImage(image, state)
  },
  updated(image, binding) {
    const state = states.get(image)
    if (!state) return
    state.onFailure = binding.value
    inspectCompletedImage(image, state)
  },
  beforeUnmount(image) {
    const state = states.get(image)
    if (state) image.removeEventListener('error', state.onError)
    states.delete(image)
  }
}
