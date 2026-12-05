# POULTRA Alerts

Open Alerts to see observed warnings, vaccination reminders and tomorrow's conditional egg-production outlook.

- Feed stock uses purchased kilograms minus cumulative consumed kilograms from Feed. A watch appears at 15% or less of recorded purchased stock.
- Daily intake and egg counts are compared with the same farm's average from up to seven previous days. At least three recorded days are required. A total below 85% of that baseline triggers a watch. A logged zero counts, while a missing day is skipped.
- Use Feed → Daily feed intake to save a farm's daily total in the current browser. It replaces the matching Operations Register intake for alert calculations. A register row must match a unique saved farm name to contribute to that farm.
- Climate flags use recorded values outside 18–35°C or 40–85% humidity. Indoor sensors, manual logs and outdoor weather are labeled separately. These are operational watch ranges.
- In Health Records, enter a vaccine and tick Schedule vaccination for the selected date. On that date Alerts shows Vaccination due today. Mark vaccination given in Health Records to clear the due reminder. The marked record retains the scheduled record date.
- Tomorrow's outlook uses a same-farm drop in reported intake and flagged climate readings from today. It indicates a conditional risk for laying birds. Missing or incomplete logs can affect the result.

Run the rule checks with Node.js 24: `node tests/alert-check.mts`.
