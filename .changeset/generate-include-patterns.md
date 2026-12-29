---
'@tevm/cli': patch
---

Keep commas inside brace expressions, character classes and extended globs when parsing `generate --include`. Preserve escaped commas for the glob matcher.
