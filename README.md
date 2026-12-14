# Minecraft Server Manager Discord sidecar

A Discord bot for [Minecraft Server Manager](https://github.com/anefzaoui/minecraft-server-manager) that issues panel-authenticated power actions for one or more managed servers. The server is chosen at command time via a required Discord autocomplete option, so users do not need to know or manually add a server ID in `.env`.

Disclaimer: this project was created with AI assistance. Some parts may be rough, and you should expect bugs or edge cases while running it. It is provided as-is for hobby and personal use.

## Release checklist

Before publishing a new GHCR image version:

1. Ensure `bun test` passes locally.
2. Run the Docker build and a quick smoke test in your environment.
3. Review the generated Docker image and confirm the build is clean.
4. Update the version tag in the release workflow if needed.
5. Create and push a Git tag such as `v1.0.0`.
6. Verify the GitHub Actions workflow finishes successfully and the image appears in GHCR.
7. Record the image digest and version in your deployment notes.

## Security

If you discover a security issue or vulnerability in this project, please do not open a public issue. Instead, contact the maintainer privately and provide as much detail as possible so the issue can be addressed responsibly.

## Features

- `/minecraft start`, `/minecraft stop`, and `/minecraft restart`.
- The `server` option is required, autocomplete-backed, and populates from the manager panel’s available server list.
- `MSM_SERVER_ID` is no longer needed for normal operation and is only kept as an optional fallback for advanced/local setups.
- Power commands require the Discord **Manage Server** permission at execution time. Responses are private.

## Prerequisites

Before setup, make sure you have:

- A running Minecraft Server Manager instance that is reachable from your Docker host.
- A Discord server (guild) where you have permission to add apps and channel permissions.
- A Discord account with access to the Developer Portal.
- Docker and Docker Compose installed for the easiest setup path.
- Bun installed locally only if you want to run the project without Docker: `curl -fsSL https://bun.sh/install | bash` or install it from the Bun docs.

## Step 1: Create the bot in the Discord Developer Portal

1. Open the [Discord Developer Portal](https://discord.com/developers/applications).
2. Click **New Application** and give it a name such as `MSM Bot`.
3. Open the **Bot** section in the left sidebar.
4. Click **Reset Token** and copy the token somewhere safe. This is the value used for `DISCORD_TOKEN`.
5. Under **Privileged Gateway Intents**, leave the defaults as-is unless you have a specific need. This bot does not require privileged intents for slash commands and channel messaging.
6. Save the application and note its **Application ID**. You will need this for `DISCORD_CLIENT_ID`.
7. In the **OAuth2 > URL Generator** section, select:
   - `bot`
   - `applications.commands`
8. Set the bot permission scopes as needed, typically **Send Messages**, **View Channel**, and **Use Slash Commands**. If you want power actions to work, the guild member using the command must have **Manage Server**.
9. Copy the generated OAuth2 URL and open it in a browser to add the bot to your guild.

## Step 2: Turn on Developer Mode and collect Discord IDs

1. Open Discord settings in the desktop or web client.
2. Go to **Advanced** and enable **Developer Mode**.
3. Right-click the guild name, select **Copy Server ID**, and save it as `DISCORD_GUILD_ID`.
4. In the Developer Portal, open your application and copy the application ID for `DISCORD_CLIENT_ID`.

## Step 3: Prepare the server manager

1. Create a brand new user account in Minecraft Server Manager specifically for the bot. This should be a dedicated panel user, not your personal admin account.
2. Give that bot account only the permissions it needs for the target server, ideally **View** and **Power** on that server only, and do not enable 2FA for it.
3. Save the bot account username and password somewhere secure; these will be used for `MSM_USERNAME` and `MSM_PASSWORD`.
4. Make sure the bot user has access to the correct server and can view that server from the panel.
5. The server is selected in Discord by the `server` command option, so users do not need to know the server ID ahead of time.
6. Optional: set a friendly default label like `SMP` in `MSM_SERVER_NAME` only if you want a local fallback name.
7. Put the manager URL, username, and password into environment variables or `.env`.

## Step 4: Install dependencies and configure the bot

1. Open a terminal in the project root.
2. Install Bun dependencies:

```bash
bun install
```

3. Copy the example env file:

```bash
cp .env.example .env
```

4. Fill in the values in `.env`:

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

`MSM_SERVER_ID` is optional for advanced setups only. The slash command itself requires a `server` selection, so normal use does not require any server ID to be manually added to `.env`.

5. Restrict permissions on the file if needed:

```bash
chmod 600 .env
```

6. If the panel is only available over HTTPS or through a reverse proxy, set `MSM_URL` to the HTTPS URL and set `MSM_FORWARDED_HTTPS=false` when appropriate.

## Step 5: Run the bot locally

Start the bot in development mode with Bun:

```bash
bun run dev
```

Or do a production-style local build/test cycle:

```bash
bun run build
bun test
```

## Step 6: Invite the bot to the server

1. In the Discord Developer Portal, open **OAuth2 > URL Generator**.
2. Choose the `bot` and `applications.commands` scopes.
3. Set the bot permissions to include at least **View Channel** and **Send Messages** in the target channel.
4. Copy the generated URL and open it in a browser.
5. Choose the guild you want to add it to and confirm the installation.
6. After the bot joins, it will register its guild slash command on startup.

You should now be able to use `/minecraft start`, `/minecraft stop`, or `/minecraft restart` in the guild to control the server.

The `server` option is required and is populated from the panel via autocomplete. You can type to filter or choose a server from the list. The command will not run without a selected server.

## Step 7: Run it with Docker Compose

Run from the project root:

```bash
docker compose up -d --build
```

Check logs:

```bash
docker compose logs -f
```

The existing external `minecraft-panel` network and manager must already be running. This project expects the manager to be available over Docker networking and uses the configured `MSM_URL` to reach it. If your manager is not on the same network or is behind a reverse proxy, update the URL and Compose setup accordingly.

The supplied URL reaches the manager by container name over the existing Docker network. That manager's Compose configuration sets `COOKIE_SECURE=true` and `TRUST_PROXY=1`, so the example also sets `MSM_FORWARDED_HTTPS=true`: the bot sends `X-Forwarded-Proto: https` to allow a secure session cookie over the private Docker connection. **This header does not encrypt traffic.** Use it only on a trusted isolated network with a correctly configured manager; credentials and cookies travel in plaintext on HTTP. Prefer an HTTPS panel URL and set `MSM_FORWARDED_HTTPS=false` when the panel is reachable through HTTPS.

The bot retries an expired session once; failed login attempts are paused for 15 minutes to avoid repeatedly locking the account. Restart the bot after correcting credentials. The manager's internal panel API may change between releases; this project targets the current upstream `/login`, `/api/servers`, `/api/servers/live`, and `/api/servers/:id/{start,stop,restart}` endpoints. Pin and test manager upgrades.

## Modern Bun dev workflow

This project uses a modern Bun-based TypeScript setup with a direct runtime and a build step for production.

- Local dev: `bun install` then `bun run dev`
- Production build: `bun run build`
- Tests: `bun test`
- Container build: `docker build -t ghcr.io/<OWNER>/msm-discord-bot:local .`

## Publishing to GHCR

This repository includes a GitHub Actions workflow at [.github/workflows/ghcr-publish.yml](.github/workflows/ghcr-publish.yml) that builds and pushes the image to GitHub Container Registry.

To publish:

1. Push this repo to GitHub.
2. Ensure the repository has GitHub Actions enabled.
3. If you want the image under your personal namespace, use a repo owner such as `ghcr.io/<your-user>/msm-discord-bot`.
4. The workflow triggers on pushes to `main` and on version tags matching `v*`.
5. The published image is tagged with the branch or tag name plus `latest` on the default branch.

Example commands:

```bash
# local image build
bun install
bun run build
docker build -t ghcr.io/<OWNER>/msm-discord-bot:latest .

# push to GHCR
docker login ghcr.io -u <GITHUB_USERNAME>
# or use a GitHub Actions workflow with GITHUB_TOKEN

docker push ghcr.io/<OWNER>/msm-discord-bot:latest
```

To pull it later:

```bash
docker pull ghcr.io/<OWNER>/msm-discord-bot:latest
```

## Versioning / release tags

For GHCR image versioning, create a tag like this before publishing a release:

```bash
git tag v1.0.0
git push origin v1.0.0
```

This will trigger the workflow and publish a versioned image in addition to the `latest` tag on the default branch.

## Troubleshooting

- **Login failure:** verify credentials, account permissions, panel setup, and secure-cookie/proxy settings. 2FA-protected accounts cannot be used for unattended login.
- **Server not found:** verify the server ID and that the account has View permission.
- **Autocomplete empty:** confirm the bot account can access `/api/servers` and that the panel returns server entries with `server_id` or `id` names.
- **No announcements:** verify channel ID, guild membership, and bot channel permissions. Inspect bot logs for polling or send errors.
- **Power request timed out:** the panel may still complete it. Check the actual server state in the panel before retrying.

Local tests: `bun install && bun test`.
