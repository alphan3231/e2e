---
'e2e': patch
'@e2e-dev/core': patch
---

Fix `screen.scrollUntilVisible()` and `locator.scrollUntilVisible()` swiping a target away when it came into view while the swipe waited for its scroll container. The target is read again right before each swipe.
