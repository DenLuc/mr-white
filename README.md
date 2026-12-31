# Mr. White

A live party word game for 3 to 12 phones. One person hosts, and friends join with a link, QR code or 6-character code. No account needed.

Play: https://denluc.github.io/mr-white/

- `index.html`: the game, its rules and screens
- `words.js`: 532 word pairs by topic. Add your own by editing this file
- `net.js`: the live connection between phones
- `vendor/`: MQTT.js and qrcode-generator, unmodified

There is no build step and no server. GitHub Pages serves the files as they are. The host's phone runs the game, so it has to keep the page open.

Phones talk through EMQX's free public MQTT relay. Messages are encrypted with a key made from the game code. The relay is meant for prototypes and comes with no uptime promise. For regular use, put your own relay's address in `RELAYS` at the top of `net.js`.
