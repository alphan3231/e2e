---
'e2e': patch
'@e2e-dev/core': patch
---

Recheck the target in `screen.scrollUntilVisible()` and `locator.scrollUntilVisible()` after resolving the scroll container. If the target is already visible at that check, skip the swipe.
