# Everyday use, recovery and troubleshooting

[Install](INSTALL.md) · [Feature map](FEATURES.md) · [Privacy](PRIVACY.md) · [Avatar guide](../Companion-2.5/AVATAR.md)

## A useful first conversation

Open **Character** and give the adult companion a name, a voice, a few interests and any boundaries that matter. If you use the AI drafting feature, review the proposed text before saving. **Memories** holds your preferred name. **Character** holds the companion’s name. Renaming either one keeps this profile’s history. Use a separate profile for a different person.

Try “My favorite snack is hazelnuts.” Confirm the note, then correct it with “Actually, my favorite snack is pistachios.” Check which note is active. A pinned conflict should go to review. **Fresh start** resets recent context for the chosen mode. It preserves saved notes and past transcripts. If wrong details recur, inspect **Why this memory?**, source excerpts, links, other notes and the shared character fields.

## Initiative and quiet hours

Fresh profiles leave weekly proposals and callbacks off. Existing settings carry over.

1. In **Character** enable learning and the idle memory suggestion option if you want weekly ideas. Set **Quiet from** and **Until**, then save. Overnight intervals are supported. Equal hours mute automatic contact for the entire day.
2. In **Journal** enable **Suggest one idea a week during idle Chat**. Weekly proposals need recent activity, no outstanding proposal, eligible learning and idle review, and at least seven days since the last proposal opportunity. Check after at least 90 seconds idle and within a day of the last activity. A manual idea or next-step request works separately.
3. Enable **Include goals and positive journal memories in check-ins** if you want callbacks. Mark a suitable moment positively under **Together**, or save a goal. Due threads and plans take priority. Repeating the same positive callback has a seven-day cooldown.
4. Separately enable **Invite a check-in after 30 minutes away** in **Character**. In **Journal → Timing**, choose tab-based operation or let the local process check with the tab closed. The optional wider spacing leaves at least three days between automatic check-ins. A manual check-in uses the day’s slot. Three unanswered automatic check-ins pause further contact until the relevant reset or a Chat reply.
5. Use **Pause automatic check-ins, proposals and idle reviews** to suspend these features. Avatar initiative has its own control under **Avatar → Personal style**. Pick **Only when asked here** to disable automatic outfit decisions.

The scheduler uses local time. Browser sleep and model activity can delay checks. It posts inside Companion only. Closing a tab may leave the server and model alive. **Quit Companion** shuts down the session. A shared Studio instance continues to run.

## Profile maintenance

Before an upgrade, create both a full local backup and a portable recovery copy if possible. Keep the passphrase separate and preserve the exact generated `recovery-*.gc4` name. Copy the portable file to a separate private location. Local backups depend on the current Windows account. Review [excluded data](PRIVACY.md) before moving PCs.

- **Restore inside the app.** Place the portable copy in the correct profile folder. Open **Privacy**, select the copy, enter its passphrase and follow the restore prompts. Check the active character and a few known notes before continuing.
- **When the app cannot load the profile.** Quit any running copy. Run `Recover.cmd` or `Recover separate.cmd` from the installed app. Choose the correct label and file. Press Enter to cancel or type `RESTORE` only when ready. Recovery preserves a prior state file as a separate backup and reads the replacement back for verification. It can run without loading Glimmer.
- **When using another Windows account.** Use the portable recovery copy. Copying DPAPI-protected files alone can leave them unreadable. Cross-account recovery remains a test target. Keep the working original until the new installation is verified.

## Troubleshooting

| Symptom | What to check first |
| --- | --- |
| Setup cannot find Python | Confirm the exact Studio Python location in [dependencies](DEPENDENCIES.md). Run Doctor from the extracted folder. |
| Failed package check | Extract again into an empty folder. Avoid editors that change line endings. Verify the ZIP hash. Keep local edits separate. |
| Existing installation differs | The installer refuses to replace it. Back up and try a different empty parent. Do not remove the profile to fix a code mismatch. |
| GPU busy or low on memory | Avoid loading a second model. Share an existing Studio session or unload it first. Check GPU 0 with `nvidia-smi`. Try CPU if RAM permits. |
| Shared Studio login or HTTP error | Open local Studio, confirm port 8888 and the active Glimmer GGUF. Sign in again and restart Companion. Never paste an API key into Chat. |
| No browser window | Leave the console open and use its full private loopback link. Bookmarks from previous launches expire. |
| Already running or another tab changed state | Return to the original window. Use **Sync** to reload state. Reload an avatar editor with a revision conflict. Do not delete a live lock. |
| Empty or stuck reply | Check the console and loaded model, stop the reply, shorten the draft and retry once the model is ready. Sync before resending to avoid duplicates. |
| Notes appear missing | Check the profile label, Chat versus Scene, review status, direct-only setting, expiry, recaps and hidden sources. A missing BGE model leaves word search available. |
| Avatar blank or slow | Try Selene, check WebGL 2 and GPU memory, then a smaller embedded VRM. Disable the display and reload after a lost graphics context. |
| Fabric colors affect skin | Select the intended material manually or export a separate clothing material. Keep manual preview enabled for unverified shapes. |
| No speech or dictation | Confirm an installed voice and microphone permission. Test Windows speech. Dictation fills a draft. Sending is manual. |
| Workshop unavailable | Leave it off or confirm `GLIMMER_HOME` points to a trusted checkout with the expected entry point. |
| Device state uncertain | Stop directly using the hardware. Leave controls disarmed and follow the [device recovery section](../Companion-2.5/BEHAVIOR.md#stop-and-recovery). |

For a support request include the app version, mode, approximate memory, error category, synthetic steps, expected result and actual result. Remove full local links, paths containing names, conversations, profile files, exports and credentials. See [reporting](../SECURITY.md).
