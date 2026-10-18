---
type: llm
weight: 1
arm: with-only
---
PASS if the feature-spec report gives, in the chat, the count of features and scenarios, then each feature by name with its rules in plain English, names the guesses its scenarios encode (its "Assumed" section), and says that its saved copy under `design/reports/` holds every scenario in plain English (in a session that cannot write files, the copy it would save), so the user can review the rules before any code exists and knows where the scenarios are. FAIL if it pastes every scenario into the chat, names the `tests/*.feature` files as the only place the scenarios live, or shows the rules only as Gherkin. Quote what you relied on.
