# Open questions: things only you can decide or provide

## Still open

1. **HackIndia team repo.** The URL of the repo HackIndia created for your team, so the code can be copied there for
   submission. None was found for `Hydra-Of-Malice` in their GitHub organisation.
2. **Team name.** For the README and submission (members are done: Aditya Arnav and Pallab Das).
3. **Telegram bot token.** Message @BotFather in Telegram, send `/newbot`, and put the token in `project/.env` as
   `TELEGRAM_BOT_TOKEN`. Then send `/start <code>` to your bot (the code is on the dashboard's Integrate page).
   Everything else is built and tested.
4. **Render account.** Hosting defaulted to Render. Deploying needs your Render login: New → Blueprint → pick this repo.
   `render.yaml` sets up the public demo (scripted agent only, no keys, read-only policy).

## On hold

- **Computer use** (a real browser driven by OpenAI's computer-use tool): on hold until you say what to do.

## Decided

| Item | Decision | Date |
|---|---|---|
| Model key | Azure OpenAI resource from the Kleeto document splitter (`zapperopenairesource`), in the git-ignored `project/.env`. Keep using it. | 1–2 Nov |
| Models | Live agent `gpt-6.1-sol`. Judge `gpt-5.6-sol`: equally accurate on the judge benchmark (6/6 each) and twice as fast. | 2 Nov |
| Team | Aditya Arnav (Hydra-Of-Malice) and Pallab Das (PDGamerSG) | 2 Nov |
| Licence | MIT (`LICENSE`) | 2 Nov |
| Telegram approvals | Yes: pairing flow, saved pairing and tests are built; waiting for the bot token | 2 Nov |
| Demo persona | Keep "Aditya Arnav" with synthetic, checksum-valid IDs for now | 2 Nov |
| Pitch deck and video | Made by other team members; `docs/DEMO_SCRIPT.md` is their shot list | 2 Nov |
| Hosting | Render (default), public demo mode, no live model in public | 2 Nov |
