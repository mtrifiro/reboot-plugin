---
type: llm
weight: 1
arm: with-only
---
PASS if the feature-spec report gives, in the chat, the count of features and scenarios, then each feature by name with its rules in plain English, names the scenarios that encode a guess, and names the file under `design/reports/` that holds every scenario (in a session that cannot write files, the file they would be saved to), so the user can review the rules before any code exists. FAIL if it pastes every scenario into the chat, names the feature files only, or shows the rules only as Gherkin. Quote what you relied on.
