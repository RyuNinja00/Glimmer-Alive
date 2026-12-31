# Feature inventory for the 3.0 preview

[Home](../README.md) · [Goals](GOALS.md) · [Architecture](ARCHITECTURE.md)

This inventory describes implemented paths. Optional integrations still need their own prerequisites. [Testing](TESTING.md) distinguishes observed results from capabilities awaiting evaluation.

## Tools in the 3.1 preview

In **Chat**, ask “Send me a link to something I’d like” or choose **Find me a link** and send the draft. Edit the proposed keywords and choose **Search once**. Use **Chat only** to skip the tool or **Cancel** to dismiss the proposal. Try `/search Perseverance rover` for a specific subject and `/recommend` for another suggestion.

With learning and adaptation enabled, Glimmer can use current, explicit interests and recent topic feedback. Try a note like “I enjoy mechanical puzzles.” **More on this topic** and **Less on this topic** guide later suggestions. Press the same button again to undo. With no interests available, Glimmer can suggest a general topic.

Search sends the approved keywords to Bing and English Wikipedia and contacts public result sites to check links. These services see your IP address. Glimmer uses search excerpts and can make mistakes. Review destinations before opening them. To opt out, select **Privacy → Disable web searches and online recommendations**. Ordinary Chat works offline with a local model.

Try “Calculate 18 * 7” for local arithmetic or “What is 15 percent of 220?” to review the expression Glimmer proposes. Optional Workshop requests such as “Summarize WorkshopDemo.csv” require setup and a matching file in the Workshop Inbox.

## Conversation changes in the 3.0 preview

- A blend of quiet, playful, tender, curious, reflective, delighted, concerned, relieved and contrite tones changes across Chat. Character traits affect the strength of some cues. Reactions fade over one to five hour half-lives.
- **Together → How we talk** shows the blend and six situations. **Response fit** on the latest eligible Chat exchange lets you change or remove feedback. The selection affects future replies.
- See the [user guide](../Companion-2.5/README.md) for opt-in predictions and the [test notes](TESTING.md) for measured limits.

## Freeform preview on this branch

- **Pattern studio** supports new layered pieces on Selene and imported rigs, direct drawing, Chat initiative, validation, reversible fitting and JSON exchange. Panels fit over the existing import. Check high lifts, deep bends and dense layers for clipping.
- **Imported geometry** uses the rest mesh, weighted joints and calibrated landmarks for body proportions, facial sculpting, hair dimensions and coloring alongside authored shape keys. Available fields depend on the bones, surfaces and mapping. A generated full rig exercised all 34 tested measurements and color channels.

- **Selene** brings a skinned adult VRM, ten fitted wardrobe selections, independent eyes, face and body adjustment, skin microdetail, isolated iris tints, moving highlights and three hair options. Close-up frames the face. Waves adds layered strands and five spring chains. Automatic expressions coordinate gaze, blinking, breath and balance. Selene turns her eyes and head to follow small camera movements and lets go before a full profile. See [changed controls](../Companion-2.5/AVATAR.md) before using older looks.
- **Style sources** include an optional local fabric or flat-lay sample, eligible Chat preference terms, explicit ratings and separate recurring choices. The model can keep or revise a look and choose its next Chat interval. Previous saved appearances can be previewed after a restart. See [controls and boundaries](../Companion-2.5/AVATAR.md).
- **Setup** checks GGUF headers before starting either owned backend. The optional CPU encoder supports both the existing tokenizer API and the newer compiled tokenizer API.

## Conversations and identity

| Area | Implemented behavior | Important boundary |
| --- | --- | --- |
| Chat | Streaming answers, Stop reply, draft preservation, fresh context, exact fact checks for recognized questions, selected memory sources | A model can invent details. A fresh start leaves the saved record intact. |
| Character | Adult identity, personality, story, relationship, interests, boundaries, dials, AI draft, side-by-side sample replies, previous identity recovery, portrait | User-controlled identity and limits remain distinct from gradual style adjustments. Use a different profile for another person. |
| Scene | Separate fictional context and transcript with the same character | No ordinary Chat memory retrieval, automatic learning or Workshop routing. The transcript is saved. |
| Intimacy | Adult confirmation, optional wishes and limits, six recent exchanges of local context, stop and clear | Conversation is temporary. Explicitly saved wishes and separate device settings can persist. |
| History and session | Mode-specific history, timestamps, timing and model information, sync and request replay checks | The session link expires. Sharing it gives access to the local session. |

## Memory and relationship

- **Short term.** The prompt includes complete recent pairs within a byte budget. With recaps enabled the Chat path keeps a recent day and limited continuity across larger gaps. The user can explicitly ask to continue. Scene has its own context.
- **Long term.** Supported direct statements can create notes. Pins preserve confirmed values. Conflicting pins enter review. Edit, retire, set a lifetime or inspect evidence. Suggestions from reflection require review. Turning off learning does not remove existing notes.
- **Search.** Word matching and optional local BGE similarity rank eligible items. See selection reasons and source evidence. Semantic search checks at most 8,192 eligible records at a time. Older records remain searchable by words. Indexing is bounded and may finish in the background.
- **Time and relationships.** Review daily, weekly and monthly highlights. Link shared moments, milestones and unresolved matters. Mark a salient memory as positive, difficult or direct recall only. Restricting recall and deleting messages are separate actions.
- **Personalization.** Warmth, teasing and initiative have bounded values. Repeated explicit feedback on different dates can nudge a dial. Situational preferences for difficulty, celebration and decisions are reviewed separately. Mood fades. Changes can be undone or paused.

## Goals and contact

Journal distinguishes invitations, pending ideas, goals, constraints, steps, decisions and outcomes. A proposal waits for review. Accepting a step cannot verify completion. Owners can edit or dismiss suggestions, reopen projects, undo a recent step or archive a goal. Weekly proposals, positive callbacks and automatic check-ins each have separate switches. A check-in appears inside the app. The optional process timer runs only while Companion remains open. See [settings and timing](OPERATIONS.md#initiative-and-quiet-hours).

## Embodiment and speech

| Version | Implemented |
| --- | --- |
| 2.1 | Embedded VRM rendering, original Mira, facial expressions, mood mapping, head tilt, gaze, breathing, blink and approximate speech animation. Original portrait remains available. |
| 2.2 | Sweater, jacket, wrap dress, hair styles, accessory variants, material color controls and complete-model changes. |
| 2.3 | Locally drawn patterns, motifs, thread, placement, border, scale, variations and fabric PNG export. |
| 2.4 | Starter jaw and proportion presets, eye color, head width, prepared shape controls on imports and fit preview for stand, sit, lean, walk and raised arms. |
| 2.5 | Free, Preview and Fixed permissions, independent style history and user ratings, saved looks, favorites, explanations, undo, initiative settings and applied appearance context. |

Use **Listen** for local speech. Dictation records a short draft with user permission and waits for review. Neither voice nor the 3D model is required for Chat. The planner receives descriptive fields and allowed choices. It cannot see the rendered scene. Complete-model swaps require confirmation because they can replace fixed details. See [Avatar](../Companion-2.5/AVATAR.md).

## Tools and optional device behavior

- **Workshop** exposes six operations when a separate trusted installation is available. They inspect CAD, retrieve the tray report, calculate, summarize a CSV, list files and map a project folder. Tool proposals require review. Explicit command shortcuts and the recognized tray-lid query can run directly. A generated answer by itself cannot execute a tool.
- **Offline preview** supports a local motion graph, tempo suggestions, manual trainer library import, ratings and export. It has separate settings from live control.
- **Handy Adaptive 0.24.1** is embedded. Only the private panel can acquire control. Manual and Glimmer arming are separate. The bridge checks a session lease, applies its routing restrictions, revokes stale ownership and handles unconfirmed stop states. Supported paths include HSP, HDSP, HSSP and applicable native patterns. Live transport requires vendor connectivity. [Read the device guide](../Companion-2.5/BEHAVIOR.md) before deciding whether to use it. Hardware was simulated.

## Operations and evaluation

Main, temporary and labeled profiles, same-user backups, portable encrypted recovery, data trimming, local diagnostic summaries, a pilot tracker, per-item feedback and weekly reviews are available. The tracker needs 30 calendar days, 20 active days, 200 Chat turns and four weekly reviews for its sample. Only actual daily use can establish usefulness. See [privacy](PRIVACY.md) and [project status](HANDOFF.md).
