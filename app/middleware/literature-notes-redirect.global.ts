import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import legacyNoteRoutes from '../features/content/model/legacy-literature-note-routes.json'

// These legacy URLs held introductions and author notes, now in the work page.
// Keep their exact recorded destinations; all actual reading routes pass through.
const redirects: Readonly<Record<string, string>> = legacyNoteRoutes

export default defineNuxtRouteMiddleware((to) => {
  const destination = redirects[to.path.replace(/\/$/, '')]
  if (destination) return navigateTo(destination, { redirectCode: 301, replace: true })
})
