# What Orrery does not do yet

Kept honest on purpose: if it is on this list, no screen, listing or readme may claim it.

**The workspace**
- Sync speaks to a host's web interface (GitHub, Gitea, Forgejo). There is no git on the device, so no local clone, no other hosts,
  no commit signing, and nothing that merges for git itself when you merge by hand.
- You paste an access token. There is no sign-in with the host.
- A host's issues and pull requests are not mirrored as tasks.
- What belongs to one device (its layout, its text size) stays on it, and the look is not kept in the repository.
- One workspace at a time, one person's. There is no history view; the repository has it.
- Your code history is read by the scripts in `web/scan`, not by the app.

**Every app**
- Home screen widgets on Android only ([how](WIDGETS.md)). No global keys, no talk with other apps on the device, no notifications while the app is closed.
- Apps do not update themselves.
- Attachments are not kept in the workspace, and voice input is only there where the browser has it.

**Per platform**
- iPhone and iPad: builds and starts in a simulator; not signed, not on TestFlight. The home indicator has no gesture of ours.
- Windows and Mac: not signed, so both systems warn before the first start. No installer for Windows, one `.exe`.
- Linux: `.deb` and `.tar.gz`. No Flatpak or AppImage.
- Ubuntu Touch: the web view is a 2020 one, and the system has no keyring for confined apps. Never started on a phone.
