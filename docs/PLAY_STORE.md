# The Play listing: what to answer, and why

The listing's words are in `mobile/fastlane/metadata/android/en-US`. The answers below follow from the code as it is; when a row
in [PRIVACY.md](PRIVACY.md) changes, change them too.

| question | answer |
|---|---|
| App or game, category | App, Productivity |
| Free or paid, ads, in-app purchases | Free, none, none |
| Privacy policy | the address of `docs/PRIVACY.md` on the main branch |
| App access | All of it is available without signing in |
| Target age | 18 and over |
| Content rating | Utility, productivity: no to every question; no exchange between users |
| News, government, financial, COVID-19 | No |
| Health apps declaration | Yes, "Stress management, relaxation, mental acuity" is the nearest: Orrery keeps your own check-ins and body notes, on the device only. It is not a medical device and reads no health data from the phone |
| Advertising ID | Not used |
| Permissions | `INTERNET` only |

## Data safety

Play counts anything an app sends off the phone as collected, even when it goes to a place the person owns and we never see it. So
the true answers are:

- Does the app collect or share any of the required user data types? **Yes.**
- Encrypted in transit? **Yes** (plain http is allowed only to a model on the phone itself).
- Can people ask for their data to be deleted? **Yes**: in the app, and in their own repository. We hold none.

| type | collected | shared | required | why |
|---|---|---|---|---|
| Other user-generated content (tasks, notes, dates) | Yes | No | Optional | App functionality: the repository or the model the person connects |
| Approximate location (a place they type) | Yes | No | Optional | App functionality: the weather |

Shared is No because every transfer is started by the person, to a service they named. Everything else is **not collected**: no
name, e-mail, contacts, identifiers, diagnostics, crash logs, app activity, or health data (check-ins and body notes never leave
the phone). The access token is sent only to the host it belongs to, to sign in.
