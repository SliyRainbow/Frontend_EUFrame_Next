# Media playback fixture

`playback-fixture.mp4` is the existing synthetic 5,772-byte clip used by the backend browser smoke tests. The frontend keeps its own copy so its browser tests run independently of a backend checkout. `media-authoring-layout.spec.ts` serves it through mocked media endpoints to verify on-demand video loading and preview cleanup. `video-playback-lifecycle.spec.ts` uses the same clip to verify pending playback cancellation, page cleanup and episode switches with the actual player. It contains no uploaded user content.
