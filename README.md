<p align="center">
  <img src="resources/icons/themes/midnight.svg" width="128" alt="OpenVPN Autopilot logo">
</p>

<h1 align="center">OpenVPN Autopilot</h1>

<p align="center">
  Your VPN, on when you need it and off when you don't.<br>
  A macOS menu bar app that drives <a href="https://openvpn.net/client/">OpenVPN Connect</a> for you.
</p>

<p align="center">
  <a href="https://shobhit-28.github.io/openvpn-autopilot/"><strong>Website</strong></a> ·
  <a href="https://github.com/shobhit-28/openvpn-autopilot/releases/latest"><strong>Download</strong></a>
</p>

---

## What it does

**Wi-Fi rules.** Tell Autopilot which networks need the VPN, such as the office. When you join one of them, the VPN connects by itself. When you join any other network, it disconnects. If you connect or disconnect yourself, Autopilot steps back and leaves the VPN alone until you change networks or click **Resume**.

**Excluded sites (split tunnelling).** Pick sites that should skip the VPN and use your normal connection, while everything else stays on the VPN. This helps with streaming services that block VPNs and with sites that are simply faster without one. Netflix, Prime Video, JioHotstar, Spotify and Reddit are ready to switch on, and you can add any website. Subdomains are included.

**Menu bar.** Autopilot lives in the menu bar, so the window can stay closed. The icon shows the state at a glance:

| Icon | Meaning |
|---|---|
| 🟢 Green | VPN connected |
| 🟠 Amber | Automation paused, VPN off |
| 🔴 Red | VPN off |

From the menu you can connect or disconnect, turn automation on or off, resume it after a pause, and turn on **Open at login**.

**Themes.** Midnight and Daylight, or one of 15 themed looks with their own colours, animated art and matching Dock icon:

- **Heroes:** Batman, Deadpool, Thor, Iron Man, Spider-Man
- **Anime:** Naruto, Jujutsu Kaisen, Evangelion, Demon Slayer, One Piece
- **Games:** Fallout, Pac-Man, Portal, Zelda, Halo

The animations pause while the window is hidden and turn off when macOS **Reduce motion** is on.

## Requirements

- macOS (Apple Silicon or Intel)
- [OpenVPN Connect](https://openvpn.net/client/) with at least one profile imported

## Install

Download the build for your Mac from the [latest release](https://github.com/shobhit-28/openvpn-autopilot/releases/latest), or use the button on the [website](https://shobhit-28.github.io/openvpn-autopilot/), which picks it for you:

| Your Mac | File |
|---|---|
| Apple Silicon (M1 and newer) | `OpenVPN-Autopilot-arm64.dmg` |
| Intel | `OpenVPN-Autopilot-x64.dmg` |

To check, open  → **About This Mac**: it shows *Chip: Apple M…* on Apple Silicon and *Processor: … Intel* on Intel.

1. Open the `.dmg` and drag **OpenVPN Autopilot** into **Applications**.
2. Open it. macOS says it can't verify the developer, so click **Done**.
3. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to OpenVPN Autopilot. Confirm with your password or Touch ID.

You only do this once. The prompt appears because the app is not signed with a paid Apple developer certificate. No Terminal commands are needed.

**Updating:** quit Autopilot from its menu, then install the new version the same way, replacing the old one. Your networks and settings are kept.

## Getting started

1. **VPN Profiles:** choose the default profile Autopilot connects with. Profiles come from OpenVPN Connect, and you can give them friendlier names.
2. **Wi-Fi Rules:** while on a network, give it a name such as *Office* or *Home*. Switch **auto-connect** on where you need the VPN. Each network can use the default profile or a specific one.
3. **Excluded Sites (optional):** click **Set up**. macOS asks for your password once to install a small system helper. Then switch on services or add websites. A site shows **Active** once it really goes around the VPN.
4. **Settings → Startup:** turn on **Open at login** so your rules always apply. Click **Apply recommended settings** so OpenVPN Connect doesn't connect by itself or ask before disconnecting, either of which would fight your rules.

## Good to know

- **Networks are recognised by their router, not their name.** macOS only shows Wi-Fi names to apps with an Apple certificate, so Autopilot identifies each network by its router's hardware address. That's why you name networks yourself.
- **Excluded sites only work while Autopilot is running.** After you quit, they go through the VPN again. Browser tabs that were already open can take up to a minute to follow.
- **Never exclude sites you need the VPN for,** such as your company's git server or internal tools. They would stop working.
- **Excluded traffic is not hidden.** The Wi-Fi network can see which excluded sites you visit, just as it could without a VPN.
- **Closing the window doesn't quit Autopilot.** It keeps working from the menu bar and frees the window's memory until you open it again. Use **Quit Autopilot** in the menu to stop it.
- **Only one copy runs at a time.** Opening it again brings the running window to the front.

## How excluded sites work

1. The one-time setup installs a helper script at `/Library/PrivilegedHelperTools/com.shobhit.openvpnautopilot.helper` and a sudoers rule at `/etc/sudoers.d/openvpn-autopilot` that allows only that script. The script can do just four things: add host routes, remove them, write its own `/etc/resolver` files and flush the DNS cache. It checks every argument.
2. Resolver files send DNS lookups for excluded domains to a small DNS proxy inside Autopilot, on `127.0.0.1:53535`.
3. The proxy asks the Wi-Fi network's own DNS server. Before answering, it routes each returned IPv4 address through the Wi-Fi gateway, outside the VPN.
4. On quit, the routes and resolver files are removed. Anything left behind by a crash is cleaned up at the next start.

To remove the helper, go to **Settings → Troubleshooting → System helper → Remove**.

## Troubleshooting

- **Log:** **Settings → Troubleshooting → View log** shows what Autopilot did and why. The file is at `~/Library/Application Support/openvpn-autopilot/logs/autopilot.log`.
- **"OpenVPN Connect isn't installed":** check that `/Applications/OpenVPN Connect/OpenVPN Connect.app` exists. Reinstall it from openvpn.net if not.
- **"Port 53535 is already in use":** another copy of Autopilot is running, often a development copy. Quit it.
- **Start over:** **Settings → Reset** forgets networks, rules, excluded sites, profile names and settings. The system helper and OpenVPN Connect are left as they are.

## Development

Built with Electron and plain JavaScript, with no frameworks.

```bash
npm install        # also downloads Electron
npm start          # run the app with live reload
npm test           # unit tests (node:test)
npm run dist:mac   # build dist/OpenVPN-Autopilot-arm64.dmg and -x64.dmg
```

- The development copy keeps its data in `~/Library/Application Support/openvpn-autopilot-dev`, separate from the installed app.
- Apple Silicon and Intel get separate builds, each about half the size of a universal one. Both are signed ad-hoc, so no certificate is needed.
- Excluded sites need the system helper in development too.

### Project layout

```
config/          defaults and the ready-made excluded-site lists
resources/       app, theme and menu bar icons; the privileged helper script
src/main/        Electron main process: window, menu bar, IPC
src/preload/     the bridge between the window and the main process
src/renderer/    the UI: pages, themes and theme art
src/core/        automation rules and the VPN controller
src/services/    Wi-Fi and VPN monitors, excluded sites, DNS proxy, settings
src/providers/   OpenVPN Connect integration
tests/unit/      unit tests
```

## License

[MIT](LICENSE) © 2026 Shobhit Raj
