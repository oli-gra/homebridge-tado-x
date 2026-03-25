# homebridge-tado-x

A Homebridge plugin for **Tado X** smart heating systems, using the `hops.tado.com` API.

> **Note:** This plugin is specifically for **Tado X** (the newer generation). If you have the older Tado (V3+), use [@homebridge-plugins/homebridge-tado](https://github.com/homebridge-plugins/homebridge-tado) instead.

## Features

- 🌡️ **Thermostats** — current temperature, humidity, target temperature, heating state per room
- 🚿 **Hot Water Boost** — switch accessory to trigger/cancel hot water boost
- 🏠 **Presence/Occupancy** — home/away sensor (requires geo-tracking enabled in Tado app)
- 🔄 **Automatic token refresh** — OAuth tokens refresh automatically, no manual intervention needed

## Requirements

- Homebridge v1.6.0 or later
- Node.js v18 or later
- A Tado X system (Tado X bridge + Tado X thermostats)

## Installation

```bash
sudo npm install -g --unsafe-perm homebridge-tado-x
```

## Setup

### 1. Find your Home ID

Log in at [app.tado.com](https://app.tado.com). Your home ID is the number in the URL:
```
https://app.tado.com/en/main/home/123456/rooms
                                   ^^^^^^ this is your homeId
```

### 2. Authorise

Run the authorisation script once to authenticate with Tado:

```bash
node /usr/lib/node_modules/homebridge-tado-x/src/authorise.js 123456 /var/lib/homebridge/tado_tokens.json
```

Replace `123456` with your actual home ID. Open the URL shown, log in with your Tado account, and approve the request. Tokens are saved automatically.

Make sure the token file is readable by the Homebridge user:
```bash
sudo chown homebridge:homebridge /var/lib/homebridge/tado_tokens.json
```

### 3. Configure Homebridge

Add to your `config.json`:

```json
{
  "platforms": [
    {
      "platform": "TadoX",
      "name": "Tado X",
      "homeId": 123456,
      "tokenPath": "/var/lib/homebridge/tado_tokens.json",
      "pollInterval": 300
    }
  ]
}
```

### 4. Restart Homebridge

Restart Homebridge and pair the new Tado X bridge in the Home app.

## Configuration Options

| Option | Required | Default | Description |
|--------|----------|---------|-------------|
| `homeId` | Yes | — | Your Tado home ID |
| `tokenPath` | No | `<storage>/tado_tokens.json` | Path to OAuth token file |
| `pollInterval` | No | `300` | API poll interval in seconds (minimum 60) |

## Accessories

### Thermostats
One thermostat accessory per room. Supports:
- Current temperature (°C)
- Current humidity (%)
- Target temperature (5–25°C, 0.5° steps)
- Heating mode: Off / Heat / Auto (schedule)

Setting a temperature puts the room in manual override. Setting mode to **Auto** resumes the Tado schedule.

### Hot Water Boost
A switch accessory. Turning it **on** triggers a hot water boost. Turning it **off** resumes the schedule. Only available if your Tado X system controls hot water.

### Home Occupancy
An occupancy sensor showing whether anyone is home. Requires **geo-tracking** to be enabled for at least one device in the Tado app:

1. Open the Tado app
2. Go to **Settings → Your Devices**
3. Enable **Location Services** for your device

If geo-tracking is disabled, the sensor will show a fault indicator in the Home app.

## Troubleshooting

**Accessories not appearing after install:**
- Check the Homebridge log for errors
- Verify `tado_tokens.json` exists and is readable by the Homebridge user
- Re-run the authorise script if auth errors appear

**Token expired errors:**
- Tokens refresh automatically, but if the token file permissions are wrong the refresh can't be saved
- Fix with: `sudo chown homebridge:homebridge /var/lib/homebridge/tado_tokens.json`

**Rate limiting:**
- Tado limits API calls per day. Keep `pollInterval` at 300 (5 minutes) or higher
- Each poll makes 3 API calls (rooms, hot water state, mobile devices)

## API Notes

This plugin uses the undocumented `hops.tado.com` API which is specific to Tado X homes. Key endpoints discovered through reverse engineering:

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/homes/:id/rooms` | List all rooms with state |
| POST | `/homes/:id/rooms/:roomId/manualControl` | Set temperature/power override |
| DELETE | `/homes/:id/rooms/:roomId/manualControl` | Resume room schedule |
| GET | `/homes/:id/programmer/domesticHotWater/state` | Hot water state |
| POST | `/homes/:id/programmer/domesticHotWater/boost` | Trigger hot water boost |
| POST | `/homes/:id/programmer/domesticHotWater/resumeSchedule` | Cancel hot water boost |

## Contributing

Issues and PRs welcome. If you find additional Tado X API endpoints, please open an issue.

## License

MIT
