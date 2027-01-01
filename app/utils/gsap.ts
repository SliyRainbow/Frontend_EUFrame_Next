export type GsapInstance = typeof import('gsap')['gsap']

let gsapModule: GsapInstance | null = null
let gsapPromise: Promise<GsapInstance> | null = null

export function getLoadedGsap(): GsapInstance | null {
  return gsapModule
}

export function loadGsap(): Promise<GsapInstance> {
  if (gsapModule) return Promise.resolve(gsapModule)
  gsapPromise ??= import('gsap')
    .then((mod) => {
      gsapModule = mod.gsap
      return mod.gsap
    })
    .catch((error) => {
      gsapPromise = null
      throw error
    })
  return gsapPromise
}
