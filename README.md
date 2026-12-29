# AI Interview Assistant

A research prototype that supports interviewers in real time during semi-structured interviews. The interviewer and interviewee meet in a browser video call. An LLM listens to the conversation and gives the interviewer support next to their interview protocol.

> **Archival release.** This repository preserves the prototype as used in our study. It targets `gpt-4o-realtime-preview-2024-12-17` and the beta version of OpenAI's Realtime API, which have reportedly been retired. Expect the two AI modes not to run without migrating to a current Realtime model and API. See [Adapting the prototype](#adapting-the-prototype).

## Assistance modes

| Mode | Trigger | What the interviewer sees | Name in code |
|---|---|---|---|
| **No AI** | None | The interview protocol only (baseline) | `none` |
| **On-Demand Guidance** | Interviewer clicks *Give me Analysis* | A short summary of the response and up to two probing opportunities | `interactive` |
| **Proactive Suggestion** | Automatic, when a speaker finishes a turn | One ready-to-use follow-up question, or a suggestion to move on | `responsive` |

Only the interviewer sees the AI output. It is attached to the protocol question currently selected.

## How it works

```mermaid
flowchart LR
    A[Interviewer browser] <-->|WebRTC video and audio| B[Interviewee browser]
    A <-->|call setup| F[(Firestore)]
    B <-->|call setup| F
    A -->|request session token| S[Next.js API route]
    S -->|API key| O[OpenAI Realtime API]
    A -->|mixed audio and prompts| O
    O -->|transcript and JSON suggestions| A
    A --> E[Post-interview export]
```

1. The interviewer chooses a mode, optionally uploads a protocol, and shares the room link.
2. The two browsers connect directly. Firestore is used only to set up the call.
3. When the interviewer clicks *Start AI*, both sides' audio is mixed and streamed to OpenAI.
4. The prompt combines the protocol, the selected question, and earlier summaries for that question. The model replies in JSON, which is shown under the question.
5. After the call, the interviewer can download the interaction log (JSON) and audio.

## Where to look

| Path | Purpose |
|---|---|
| `lib/openai/promptUtils.ts` | **Prompts for both AI modes** |
| `components/AssistancePanel/RealtimeAssistance/` | **AI session, triggers, response handling, and protocol display** |
| `app/room/[roomId]/page.tsx` | Video call and audio mixing |
| `app/login/page.tsx` | Mode selection and protocol upload |
| `app/post-interview/`, `components/PostInterview/` | Session summary and export |
| `app/api/session/route.ts` | Creates short-lived OpenAI session tokens |
| `context/` | Shared session state and the default protocol |
| `types/` | Protocol, transcript, and model response formats |
| `sample_protocol.txt` | Example interview protocol |

## Running locally

You need Node.js 20 or later, an OpenAI API key, and a Firebase project with Firestore enabled.

```bash
npm ci
cp .env.example .env   # then fill in your own values
npm run dev
```

Open <http://localhost:3000>, choose *Login to start a call*, and open the copied room link in a second browser window to join as the interviewee. The No AI mode does not use OpenAI.

### Protocol format

Upload a plain-text file with one question per line. Lines numbered `1:`, `2:`, and so on appear as selectable questions. Sub-questions such as `1.1:` are not displayed, but are included in the AI prompt.

```text
1: How would you describe your overall experience as a student?
1.1: What aspects do you find most enjoyable or challenging?
```

## Adapting the prototype

- **Model and API:** update `app/api/session/route.ts` and `RealtimeAssistancePanel.tsx` together. Moving off the beta API also requires changes to the session request, connection URL, and event names. Results may differ from those in the study.
- **Assistance style:** edit the prompts in `lib/openai/promptUtils.ts`.

### Known limitations

- The login page only sets up a session. It does not authenticate users.

## Data and privacy

This repository contains no participant data. If you run the prototype:

- In the AI modes, both speakers' audio is sent to OpenAI. Obtain informed consent and any required ethics approval first.
- Logs and recordings stay in the interviewer's browser until downloaded, and are lost on refresh.
- Call setup records in Firestore can contain IP addresses and are not deleted automatically. Restrict access with Firestore security rules and delete old rooms.
- `/api/session` has no access control. Do not deploy it publicly without adding some, or others could use your OpenAI account.

## Citation

If you use this prototype, please cite [our paper](https://arxiv.org/abs/2609.30388), where it is called **ProbeAssist**:

```bibtex
@misc{liu2026interviewers,
  title         = {The Interviewer's Perspective: Unpacking the Impact of Real-Time AI Interviewing Assistance on Social Dynamics},
  author        = {Liu, Zhe and Dai, Jiamin and McGrenere, Joanna},
  year          = {2026},
  eprint        = {2609.30388},
  archivePrefix = {arXiv},
  url           = {https://arxiv.org/abs/2609.30388}
}
```

## License

Released under the [MIT License](LICENSE).
