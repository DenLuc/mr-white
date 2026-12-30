// Live connection between phones, with no accounts and no server of our own.
// Every phone sends its own state, encrypted with a key made from the game code,
// through a free public MQTT relay. List more than one below and it uses them all at once,
// so one can be down.
// Offers the same calls as the Claude artifact "room": peers, presence, onPeers, onConnection.
window.mwNet = (() => {
  const RELAYS = window.MW_RELAYS || ['wss://broker.emqx.io:8084/mqtt'];
  const BEAT = 5000, GONE = 25000;
  const peer = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
  const enc = new TextEncoder(), dec = new TextDecoder();

  async function secrets(code) {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('mr-white-game-v1'), iterations: 150000 }, base, 384));
    return {
      key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
      topic: 'mrwhite/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('')
    };
  }

  async function open(code) {
    const { key, topic } = await secrets(code);
    const others = new Map(), peerSubs = [], connSubs = [];
    let mine = {}, n = 0, closed = false, clients = [], hiddenAt = 0, up = false, chain = Promise.resolve();

    const changed = () => peerSubs.forEach(f => f());
    const status = () => { const now = clients.some(c => c.connected); if (now !== up) { up = now; connSubs.forEach(f => f(up)); } };

    // one at a time, so states always leave in the order they were made
    const send = hello => chain = chain.then(async () => {
      if (closed || !clients.some(c => c.connected)) return;
      n = Math.max(n + 1, Date.now());
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key,
        enc.encode(JSON.stringify({ peer, n, hello: hello ? 1 : 0, presence: mine }))));
      const out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
      for (const c of clients) if (c.connected) c.publish(topic, out);
    }).catch(e => console.warn('send failed', e));

    async function receive(bytes) {
      if (bytes.length > 20000) return;
      let m;
      try {
        m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))));
      } catch { return; }                                   // not from this game
      if (closed || typeof m.peer !== 'string' || m.peer === peer || typeof m.n !== 'number') return;
      const was = others.get(m.peer);
      if (was && m.n <= was.n) return;                      // the same message through the other relay, or an older one
      if (!was && others.size >= 60) return;
      others.set(m.peer, { peer: m.peer, n: m.n, sameTab: false, isMe: false, kind: 'viewer', presence: m.presence || {}, updatedAt: Date.now() });
      if (m.hello) setTimeout(() => send(false), Math.random() * 250);
      changed();
    }

    function connect() {
      clients.forEach(c => c.end(true));
      clients = RELAYS.map(url => {
        const c = window.mqtt.connect(url, { clientId: 'mw' + peer.slice(0, 10) + Math.random().toString(36).slice(2, 8), keepalive: 20, reconnectPeriod: 2000, connectTimeout: 8000, clean: true });
        c.on('connect', () => c.subscribe(topic, e => { if (!e && !closed) { status(); send(true); } }));
        c.on('message', (_, p) => receive(new Uint8Array(p)));
        c.on('close', status); c.on('error', () => {});
        return c;
      });
    }
    connect();

    const beat = setInterval(() => {
      send(false);
      let gone = false;
      for (const [k, o] of others) if (Date.now() - o.updatedAt > GONE) { others.delete(k); gone = true; }
      if (gone) changed();
    }, BEAT);
    // a phone that was locked can hold a dead connection that still looks open: start afresh
    const wake = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 4000) { hiddenAt = 0; connect(); }
    };
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', connect);

    return {
      peers: () => [...others.values()],
      presence: async p => { mine = { ...mine, ...p }; send(false); },
      onPeers: f => { peerSubs.push(f); },
      onConnection: f => { connSubs.push(f); if (up) f(true); },
      close() {
        closed = true; clearInterval(beat);
        document.removeEventListener('visibilitychange', wake); removeEventListener('online', connect);
        clients.forEach(c => c.end(true));
      }
    };
  }
  return { open };
})();
