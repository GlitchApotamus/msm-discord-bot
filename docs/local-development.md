# Local development

This document covers running the bot from source locally. For normal deployment, use the published GHCR image from the main README and run it with Docker Compose.

## Prerequisites

- Bun installed locally
- Docker installed if you want to validate the container build
- A configured `.env` file with the values expected by the app

## Install dependencies

```bash
bun install
```

## Configure the environment

Create a `.env` file in the repo root:

```env
DISCORD_TOKEN=your_discord_bot_token
DISCORD_CLIENT_ID=your_application_id
DISCORD_GUILD_ID=your_guild_id
MSM_URL=http://minecraft-panel:25566
MSM_USERNAME=your_panel_username
MSM_PASSWORD=your_panel_password
MSM_SERVER_ID=
MSM_SERVER_NAME=SMP
MSM_FORWARDED_HTTPS=true
```

`MSM_SERVER_ID` is optional and only used as a fallback in advanced setups. The slash command itself requires a selected server from the panel.

## Run locally

Start the bot in development mode:

```bash
bun run dev
```

Or run a production-style local verification:

```bash
bun run build
bun test
```

## Build the Docker image locally

```bash
docker build -t ghcr.io/GlitchApotamus/msm-discord-bot:local .
```

Then run it with your local `.env` file:

```bash
docker run --rm --env-file .env ghcr.io/GlitchApotamus/msm-discord-bot:local
```

## Notes

- This file is for source-based work only.
- For production or regular deployment, prefer the GHCR image and Docker Compose instructions in the main README.
