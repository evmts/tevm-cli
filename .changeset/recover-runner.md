---
'tevm-run': patch
---

Retry failed Solidity loader setup on a later import. Keep the generated config usable after changing directories, clean up partial writes immediately, and reject failed scripts even when a caller enabled Bun shell's `nothrow` mode.
