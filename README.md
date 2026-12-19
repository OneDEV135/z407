# Z407 Remote

A local, browser-based Logitech Z407 controller using the Web Bluetooth API and the GATT protocol documented in `Protocol.md`.

## Run

Web Bluetooth requires a secure context. Serve this folder from `localhost` or deploy it over HTTPS, then open it in Chrome or Edge:

```powershell
py -m http.server 8080
```

Open `http://localhost:8080`. Click **Connect speaker**, select the Z407, and keep the speaker available for a new BLE connection.

## Attribution

Based on reverse-engineering done by [freundTech](https://github.com/freundTech/logi-z407-reverse-engineering)

Code mostly written by AI, reviewed and modified by human. 

## Implementation notes

- Filters device discovery by the documented `fdc2` service UUID.
- Subscribes to the response characteristic before sending the `8405` / `8400` handshake.
- Sends the documented audio, playback, input, pairing, and reset commands.
- Keeps all communication in the browser; no server or telemetry is used.
