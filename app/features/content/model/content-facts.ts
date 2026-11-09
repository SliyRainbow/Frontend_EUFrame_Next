export type ContentFact =
  | { kind: 'text', label: 'formats' | 'album' | 'releaseDate' | 'developer' | 'engine' | 'resolution', value: string }
  | { kind: 'languages', label: 'subtitles', values: string[] }
  | { kind: 'count', label: 'lyricsTracks' | 'discs' | 'downloadFiles' | 'releases', value: number }
