/** Synthetic protocol responses used by HTTP clients and browser fixtures. */
export function apiProblem(status: number, code: string, detail = code) {
  return { type: `urn:euframe:problem:${code}`, title: 'Request failed', status, detail, code }
}

export function httpFailure(status: number, code: string, detail = code) {
  return Object.assign(new Error(detail), { statusCode: status, data: apiProblem(status, code, detail) })
}
