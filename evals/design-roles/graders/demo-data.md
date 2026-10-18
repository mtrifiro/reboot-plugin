---
type: regex
weight: 1
pattern: '\b(demo|seed(?:ed)?|sample)[^\n]{0,40}\b(data|dataset)\b[^\n]{0,200}(\bdev(?:elopment)?[- ]only\b|\bonly (?:in|under|for) `?(?:rbt dev(?: run)?|dev(?:elopment)?)`?|\bunder `?rbt dev`?\b|\brbt dev(?: run)? only\b)|\b(?:dev(?:elopment)?[- ]only|only under `?rbt dev`?)\b[^\n]{0,200}\b(?:seed(?:ed)?|demo|sample)\b'
flags: i
---
