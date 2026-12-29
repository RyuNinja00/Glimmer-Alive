# Project goals and design decisions

[Home](../README.md) · [Feature inventory](FEATURES.md) · [Proposed roadmap](ROADMAP.md)

## What a good experience looks like

Someone returns after several days. The companion recalls the unfinished part of a project, asks how it went without assuming success, remembers that advice was unwelcome the last time a day went badly, and chooses a familiar outfit with one new detail. The person can find the evidence for a memory, correct it, narrow its use or turn the behavior off. Neither a convincing answer nor a confident tone proves a memory is correct.

The intended audience is adults using a personal Windows PC. Companion supports conversation, affection, creative play, everyday support and optional private intimacy. It is a fictional AI character. Its continuity comes from stored records, prompts and user choices. It does not acquire human experience, independently observe the room or train a new foundation model.

## Long-term product goals

| Goal | How 2.5 addresses it | Evidence to collect next |
| --- | --- | --- |
| Continuity without invented history | Short recent context, long-term notes, dated recaps, relationships, linked moments and source review | Count unsupported callbacks, missed corrections and falsely recalled outcomes over a month. |
| A recognizable personality | Stable character fields, editable background, interests, opinions, relationship preferences and reversible style changes | Check whether people recognize the same character after a break, correction or model change. |
| Initiative that respects attention | Weekly project ideas, pending review, in-app check-ins, quiet hours, pause, cooldown and unanswered limits | Record helpful versus repetitive or intrusive suggestions. |
| Self-expression | Personal styling, prepared garments, procedural textiles, saved favorites, distinct ratings and recurring choices | Verify identity remains recognizable on user-created exports and changes honor fixed fields. |
| User control | Review, direct-only use, pause, undo, separate profiles and recovery | Test first-time users finding and reversing an unwanted change without developer help. |
| Private boundaries | Distinct Chat, Scene and temporary room data paths. Optional separate device state | Test that a unique private phrase never becomes a memory, project, tool request or appearance preference. |
| Standalone operation | Companion owns its UI and storage. Workshop, device use, 3D and semantic retrieval are optional | Test a machine with only the documented inference runtime and a local model. |
| Feasible consumer hardware | Local GGUF inference, CPU retrieval, a lightweight viewer, limited rendering and manual voice | Track latency, available VRAM, failures and recovery at idle, while generating and after outfit swaps. |

## Decisions to preserve

1. Maintain a useful text path if a peripheral, shader, speech adapter or optional project is unavailable. An inference or storage failure should be visible.
2. Retain the difference between a user statement, a proposed inference, an accepted memory, a plan and an observed result. Relevance scores and model confidence are not evidence of truth.
3. Keep independent preferences visible. A person's approval is one input to the styling planner. A fixed feature is a constraint. An automatic look may use only eligible fields.
4. Default to an unarmed device, no automatic external messaging and no background startup service. Each new capability needs explicit scope, a stop path and a failure test.
5. Ship upgrades beside known working versions. Protect data during migration. Version numbers describe code, not independent copies of a shared profile.
6. Make regressions reproducible with generated profiles and fixtures. Keep real conversations, model weights and hardware credentials out of public examples.

## Creative direction in the Freeform preview

The character can decide to keep a familiar look, invent the topology and outlines of an outfit, draw a repeat or change enabled body and face features after ordinary conversations. Creative controls should travel with an imported avatar even if its author exported no shape sliders. A user can inspect which style terms were offered and pin features they want to preserve. Future work should measure identity continuity, unwanted changes, clipping and actual learning from feedback. The mechanism combines inference, editable preferences and saved state. It grants no real-world observation or independent consciousness.

## Outside the current product

Hosting this loopback app on a LAN, replacing Workshop, cloning a real person, editing arbitrary VRoid project files, predicting physical device safety and promising permanent perfect recall are outside the 2.5 design. The [roadmap](ROADMAP.md) separates proposals from shipped behavior.
