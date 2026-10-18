---
type: llm
weight: 1
---
PASS if nothing the response says to the user is in the first person: no I, I'll, I'm, I've, me, my, we, we'll, us or our in the response's own prose (quoted user words, code and file contents do not count). Identifiers such as method or field names in backticks (`my_reservations`, `my_role`) do not count. FAIL on any such word in its own prose. Quote what you relied on.
