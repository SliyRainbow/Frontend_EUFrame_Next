import { expect, type Response } from '@playwright/test'

/** Reads the application payload after a browser action and verifies the empty-response contract. */
export async function readActionData(response: Response) {
  if (response.status() === 204) {
    expect(await response.body()).toHaveLength(0)
    return undefined
  }
  return (await response.json()).data
}
