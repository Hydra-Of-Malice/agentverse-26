# Open questions — things only you can decide or provide

Everything else is built. These items are paused until you answer.

1. **OpenAI API key.** The `OPENAI_API_KEY` already set on this machine is rejected by OpenAI (401). Put a working key
   in `project/.env` (the $50 AgentVerse credits, if issued). It unlocks the model reviewer judge, the live
   "OpenAI agent" mode and the `--agent openai` eval.
2. **Model ids.** The defaults are `gpt-6.1-terra` (judge and agent). Confirm the exact ids your project can use, or
   pick others (`KAVACH_MODEL`, `KAVACH_AGENT_MODEL`).
3. **Agents API with computer use (beta).** Should the live demo agent drive a real browser via the Agents API
   computer-use tool (more impressive, needs beta access and a key), or stay on function tools (works today)?
4. **Deployment.** Where should the live demo link live: Render, Railway, Fly.io, a VPS, or Vercel (frontend only;
   the Vercel connector needs authorising first)? A `Dockerfile` is ready.
5. **HackIndia team repo.** The URL of the repo HackIndia created for your team, so the code can be mirrored there for
   submission. None was found for `Hydra-Of-Malice`.
6. **Team and credits.** Team name and members for the README. Is Pallab Das (PDGamerSG) on the team?
7. **Licence.** MIT, Apache-2.0, or none (all rights reserved)?
8. **Telegram approvals.** Should approvals also go to a Telegram bot, so the demo shows approving from a phone
   notification? Needs a bot token from @BotFather.
9. **Demo persona.** The demo uses a made-up traveller ("Aditya Arnav", synthetic PAN, card and Aadhaar that pass
   checksums but aren't real). Keep it, or use another name?
10. **Deliverables.** Pitch deck format and length, and anything else the organisers announce when the official problem
    statements come out.
