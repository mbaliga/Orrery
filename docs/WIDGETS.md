# Home screen widgets (Android)

Nine widgets, drawn by Android with Orrery closed. Each resizes both ways from one row (110 x 40 dp) up, follows light, dark, large
text and a screen reader, and asks for no permission.

| Widget | Shows | Hidden until you press Show | A press opens |
|---|---|---|---|
| Needs you | How many decisions wait for you, and the nearest day | Their titles | Today, at Needs you |
| Plan | How many things the day holds, and the slots taken | Their titles | Today |
| Next date | The next day and time, and what is still open for it | The titles, and the dates after it | Time |
| Board | Open tasks, by column | | Board |
| Focus | The day's focus blocks on a 24 hour ring | | Focus. Start begins a block |
| Sky | Projects without names. An orbit is a group (from the sixth on they share), larger has more open, solid is in progress | | The sky |
| Day | The measures you chose, for the newest day that has any | All figures | The day's measures |
| Two weeks | Fourteen days of the first of them. A small ring is a day with none | All figures | The day's measures |
| Add | Task, date, note | | That form |

## How it works

- `web/src/homescreen.js` writes a summary when something in it changes. Changes close together go out once.
- `OrreryWidgets.keep` stores it in the app's own storage, never backed up, and redraws only the widgets whose part changed.
- Every widget says when the summary was written, at the sizes with room for it.
- No timer and no alarm. A widget is not redrawn at midnight, so it writes the day out and never says "today" or "in 3 days".
- A press opens Orrery with one word from a fixed list (`PLACES` in `homescreen.js`). Anything else is ignored. A half written form stays.
- Nothing is finished, moved or deleted from a widget.
- The lens does not change what widgets show.
- `mobile/android/widget-kit` is a copy of `widget-kit` in Shared-Libraries-asoc. Change it there first.

## What it says when there is nothing to say

- No workspace: "Set up". The invented sample is never shown.
- Nothing waiting, planned, dated or open: "Nothing" or "None", and what that means.
- The workspace could not be read: the last summary stays, with its time.
- A widget that could not be drawn: "Refresh", and a press opens Orrery.

## Checked, and not

- `web/scan/homescreentest.js` and `web/tests/homet.js`: the summary, when it goes out, and where each press leads.
- `WidgetFactsTest` (JVM) and `WidgetsTest` (emulator): what each widget says empty, full, hidden and shown.
- Pictures at every size come from `widget-bench` in Shared-Libraries-asoc, on an emulator with made-up content.
- Not yet on a real phone: other makers' launchers, a press from a cold start, TalkBack, and a change arriving while the phone sleeps.
