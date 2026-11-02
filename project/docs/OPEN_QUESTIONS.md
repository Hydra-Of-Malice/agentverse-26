# Open questions: things only you can decide or provide

Everything else is built. Reply with the numbers you want to change; anything unanswered uses the default.

1. **Hosting for the live link.** Render, Railway, Fly.io, your own server, or Vercel (dashboard only)? A
   `Dockerfile` is ready. *Default: Render, as one Docker service.* Should the public link offer the live-model toggle?
   It would bill your Azure resource every time a visitor clicks it. *Default: no, scripted agent only in public.*
2. **HackIndia team repo.** The URL of the repo HackIndia created for your team, so the code can be copied there for
   submission. None was found for `Hydra-Of-Malice` in their GitHub organisation.
3. **Team and credits.** Team name and members for the README. Is Pallab Das (PDGamerSG) on the team?
4. **Licence.** MIT, Apache-2.0, or none (all rights reserved)? *Default: MIT.*
5. **Telegram approvals.** Should payment approvals also pop up on your phone through a Telegram bot? It is a strong
   demo moment. Needs a bot token from @BotFather and your chat id. *Default: skip.*
6. **Demo persona.** The fake traveller is "Aditya Arnav", with made-up PAN, card and Aadhaar numbers that pass
   checksum checks but aren't real. Keep it, or use another name? *Default: keep.*
7. **Pitch deck and video.** How many slides, and is there a template? Should the video have your voice or captions
   only? Has HackIndia announced any submission requirements or problem statements beyond `research/REPORT.md`?
   *Default: about 10 slides; a 2-minute video following `DEMO_SCRIPT.md`.*
8. **Computer use.** Should the live agent drive a real browser through OpenAI's computer-use tool (beta, slower,
   more impressive), or keep calling tools directly (works today)? *Default: keep calling tools directly.*
9. **The Azure key.** Is it OK to keep billing the Kleeto Azure resource for this hackathon? Will you rotate the key,
   since it appeared once in a tool output on 1 Nov? If you do, paste the new one into `project/.env` as
   `AZURE_OPENAI_API_KEY`.

## Resolved

- **Model key** (1 Nov): Kavach uses the Azure OpenAI resource from the Kleeto document splitter
  (`zapperopenairesource`), set in `project/.env` (git-ignored). The machine's `OPENAI_API_KEY` is dead (401) and is
  not used. If AgentVerse credits arrive, set `OPENAI_API_KEY` and clear the two `AZURE_*` lines.
- **Models** (2 Nov): the live demo agent runs on `gpt-6.1-sol`. It is no slower end to end than `gpt-5.6-sol` and
  shares less personal data unprompted. The judge runs on `gpt-5.6-sol`: it was as accurate as `gpt-6.1-sol` on our
  judge benchmark (6/6 each) and twice as fast (median 1.7 s against 3.5 s per vote). Both can be changed in `.env`.
