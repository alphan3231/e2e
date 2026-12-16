---
'e2e': patch
'@e2e-dev/core': patch
---

Fix locator matchers such as `toBeVisible` failing after 0 reads when the first read of the screen is slower than the timeout.

The first read can now run past the timeout by the timeout again, and the matcher judges what it returns. A first read that still cannot finish fails with `ASSERTION_FAILED` saying the screen could not be read.
