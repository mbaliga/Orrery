# Privacy

This is the privacy policy of Orrery (`com.asoc.orrery`), made by A System of Cells. It covers the Android, iPhone and iPad,
Linux, Windows, Mac and Ubuntu Touch apps and the page itself. Last changed: 23 December 2026.

**In short.** Orrery has no account, no ads and no analytics, and we run no server for it. We receive nothing from you. What you
write stays on your device until you connect something yourself.

## What is kept on your device

Your tasks, notes, dates, projects, settings, focus sessions, check-ins and body notes, and what you type to a model. It lies in
the app's own storage, which other apps cannot read. Removing the app removes it. On an iPhone or iPad it is part of the device
backup you set up with Apple. On Android the app leaves itself out of cloud backups; moving to a new phone carries the workspace
over, without the token.

On Android, home screen widgets draw from a short summary the app keeps in its own storage. They show counts and days; titles and
your body's figures appear only after you press Show on that widget. The summary never leaves the device and is in no backup.

## What leaves your device, and only when you turn it on

| what you turn on | what is sent | to whom |
|---|---|---|
| A repository of your own | your tasks, notes, dates and projects as files, and your access token to sign in | the host you name: GitHub, or a Gitea or Forgejo server |
| The weather | the place you typed, then its coordinates every half hour while Orrery is open | open-meteo.com |
| A model you attach | your question and the parts of your workspace it needs, and your key to sign in; you can read it before it goes | the provider you chose: Anthropic, OpenAI, DeepSeek, xAI, or a model on your own machine |

Each of them has its own privacy policy and sees your network address, as any server does. Turn any of them off in Settings and
nothing more is sent. Links you press open in your browser.

Check-ins, body notes and day measures are never written to the repository.

## Your token and keys

In the installed apps the repository token is kept by the system: the Android keystore, the iPhone and iPad keychain (this device
only), the Mac keychain, Windows' credential manager, or your Linux keyring. Ubuntu Touch has no keyring for apps like this one;
there it lies in the app's own confined folder. In a browser it is kept in memory, or encrypted under a passphrase you choose.
Keys for models are always encrypted under your passphrase, or kept in memory only. Tokens and keys are never written to an
export, a log or your repository.

## Deleting

Settings > Workspace > "Erase this workspace from the device" removes tasks, notes, dates, projects and the token. The body map and
the check-ins have their own rows under Settings. Removing the app removes all of it. Files in your repository
are yours: delete them there.

## Children

Orrery is a planning tool for adults and is not directed at children.

## Changes and questions

Changes to this text are kept in the history of this file. Ask at <https://github.com/mbaliga/Orrery/issues>.
