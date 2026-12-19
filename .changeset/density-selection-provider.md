---
'@mk7s/holochart-traces-basic': patch
---

Scatter density registers its paged selection events when it first draws instead of at import.
The package declares no side effects, so a bundler could drop the registration made at import.
