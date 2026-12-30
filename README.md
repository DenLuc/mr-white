# Mr. White

A live party word game for 3 to 12 phones. One person hosts, and friends join with a link, QR code or 6-character code. No account needed.

- `index.html`: the game, its rules and screens
- `words.js`: 532 word pairs by topic. Add your own by editing this file
- `net.js`: the live connection between phones
- `vendor/`: MQTT.js and qrcode-generator, unmodified

There is no build step and no server. GitHub Pages serves the files as they are. The host's phone runs the game, so it has to keep the page open.

Phones talk through two free public MQTT relays (EMQX and HiveMQ). Messages are encrypted with a key made from the game code. The relays are meant for light use and come with no uptime promise.
