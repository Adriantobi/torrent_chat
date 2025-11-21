// src/torrent-error.ts
var TorrentError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "TorrentError";
  }
};

// src/torrent-furrow.ts
var TorrentFurrow = class {
  peers = /* @__PURE__ */ new Map();
  peer;
  is_planted = false;
  utils = new TorrentUtils();
  identifier = this.utils.random_string();
  name;
  options = {};
  seeder;
  constructor(arg1, arg2, arg3, arg4) {
    let name;
    let options;
    let seeder;
    let rtc_client;
    for (const arg of [arg1, arg2, arg3, arg4]) {
      if (typeof arg === "string") name = arg;
      else if (this.utils.is_peer(arg)) rtc_client = arg;
      else if (this.utils.is_furrow_params(arg)) options = arg;
      else if (this.utils.is_seeder(arg)) seeder = arg;
    }
    if (!seeder) throw new TorrentError("This furrow requires a seeder");
    if (!rtc_client) throw new TorrentError("This furrow requires a peer");
    this.name = name ?? this.utils.random_string();
    this.options = options ?? {};
    this.seeder = seeder;
    this.peer = rtc_client;
    if (options?.exclusive && this.peers.size < 1)
      this.peers.set(rtc_client.identifier, {
        routing_key: rtc_client.identifier,
        is_bound: false,
      });
    if (options?.auto_plant) this.plant();
    if (options?.auto_bind) this.bind();
    return this;
  }
  plant(arg1, arg2) {
    let callback;
    let params;
    if (typeof arg1 === "function") {
      callback = arg1;
      if (arg2 && typeof arg2 === "object") params = arg2;
    } else if (arg1 && typeof arg1 === "object") {
      params = arg1;
      if (typeof arg2 === "function") callback = arg2;
    }
    if (!this.is_planted) this.is_planted = true;
    if (callback) this.peer.on("MESSAGE_RECEIVE", callback);
  }
  unplant() {
    this.is_planted = false;
  }
  send(arg1, arg2) {
    let body;
    let params;
    if (this.utils.is_message_params(arg1)) {
      params = arg1;
      if (arg2 !== void 0) body = arg2;
    } else {
      body = arg1;
      if (this.utils.is_message_params(arg2)) params = arg2;
    }
    if (!this.peers) throw new TorrentError("Seeder requires a peer to send");
    if (this.peers.size === 0)
      throw new TorrentError("Cannot send: no peers connected");
    this.seeder.send(body, params, this);
  }
  bind(routing_key) {
    this.peers.set(this.peer.identifier, {
      routing_key: routing_key ? routing_key : this.peer.identifier,
      is_bound: true,
    });
    this.peer.register_remote_binding(
      {
        id: this.seeder.identifier,
        name: this.seeder.name,
      },
      {
        id: this.identifier,
        name: this.name,
        routing_key,
      },
    );
  }
  unbind() {
    const data = this.peers.get(this.peer.identifier);
    if (!data) return;
    this.peers.set(this.peer.identifier, {
      ...data,
      is_bound: false,
    });
  }
};

// src/torrent-seeder.ts
var TorrentSeeder = class {
  peer;
  furrows = [];
  utils = new TorrentUtils();
  identifier = this.utils.random_string();
  name;
  options = {};
  constructor(arg1, arg2, arg3) {
    let name;
    let options;
    let rtc_client;
    for (const arg of [arg1, arg2, arg3]) {
      if (typeof arg === "string") name = arg;
      else if (this.utils.is_peer(arg)) rtc_client = arg;
      else if (this.utils.is_seeder_params(arg)) options = arg;
    }
    if (!rtc_client) throw new TorrentError("This seeder requires a peer");
    this.name = name ?? this.utils.random_string();
    this.options = options ?? {};
    this.peer = rtc_client;
    this.peer.register_remote_binding({ id: this.identifier, name: this.name });
    return this;
  }
  send(arg1, arg2, arg3) {
    let body;
    let params;
    let furrow;
    for (const arg of [arg1, arg2, arg3]) {
      if (this.utils.is_message_params(arg)) params = arg;
      else if (this.utils.is_furrow(arg)) furrow = arg;
      else if (arg !== void 0) body = arg;
    }
    if (!this.peer) throw new Error("Seeder requires a peer to send");
    this.peer.publish({
      message: new TorrentMessage(body || null, params),
      seeder: {
        id: this.identifier,
        name: this.name,
      },
      ...(furrow
        ? {
            furrow: {
              id: furrow.identifier,
              name: furrow.name,
            },
          }
        : {}),
    });
  }
  furrow(arg1, arg2) {
    let name;
    let options;
    if (typeof arg1 === "string") {
      name = arg1;
      if (arg2 && typeof arg2 === "object") options = arg2;
    } else if (arg1 && typeof arg1 === "object") {
      options = arg1;
      if (typeof arg2 === "string") name = arg2;
    }
    const furrow = new TorrentFurrow(name, options, this, this.peer);
    this.furrows.push(furrow);
    return furrow;
  }
};

// src/torrent-utils.ts
var TorrentUtils = class {
  constructor() {}
  random_string(minLength = 8, maxLength = 16) {
    const charset =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_-+=<>?";
    const length =
      Math.floor(Math.random() * (maxLength - minLength + 1)) + minLength;
    const array = new Uint8Array(length);
    window.crypto.getRandomValues(array);
    return Array.from(array)
      .map((byte) => charset[byte % charset.length])
      .join("");
  }
  clone() {}
  is_message_params(arg) {
    return (
      arg !== null &&
      typeof arg === "object" &&
      ("routing_key" in arg || "on_ack" in arg)
    );
  }
  is_seeder_params(arg) {
    return (
      arg !== null &&
      typeof arg === "object" &&
      ("type" in arg ||
        "internal" in arg ||
        "args" in arg ||
        "passive" in arg ||
        "durable" in arg ||
        "auto_delete" in arg ||
        "auto_plant" in arg)
    );
  }
  is_furrow_params(arg) {
    return (
      arg !== null &&
      typeof arg === "object" &&
      ("auto_bind" in arg ||
        "exclusive" in arg ||
        "passive" in arg ||
        "durable" in arg ||
        "auto_delete" in arg ||
        "auto_plant" in arg)
    );
  }
  is_peer(arg) {
    return arg !== null && arg instanceof TorrentPeer;
  }
  is_seeder(arg) {
    return arg !== null && arg instanceof TorrentSeeder;
  }
  is_furrow(arg) {
    return arg !== null && arg instanceof TorrentFurrow;
  }
  rendezvous_hash(key, nodes, count = 1) {
    if (!nodes || nodes.length === 0) return [];
    const scores = nodes.map((n) => {
      const hashInput = `${n}:${key}`;
      let h = 2166136261 >>> 0;
      for (let i = 0; i < hashInput.length; i++) {
        h ^= hashInput.charCodeAt(i);
        h = (h * 16777619) >>> 0;
      }
      return { node: n, score: h };
    });
    scores.sort((a, b) => b.score - a.score);
    return scores.slice(0, Math.min(count, scores.length)).map((s) => s.node);
  }
};

// src/torrent-message.ts
var TorrentMessage = class {
  utils = new TorrentUtils();
  encoder = new TextEncoder();
  properties;
  on_ack;
  body = null;
  constructor(message_body, params) {
    this.body = message_body;
    this.on_ack = params?.on_ack;
    this.properties = {
      message_id: this.utils.random_string(),
      routing_key: params?.routing_key,
      re_delivered: false,
      body_size: this._compute_body_size(message_body),
      headers: {
        hop_count: 0,
        retry_count: 0,
        content_type: typeof message_body,
      },
    };
  }
  _compute_body_size(body) {
    if (body === null) return 0;
    if (body instanceof Uint8Array) {
      return body.byteLength;
    }
    switch (typeof body) {
      case "string":
        return this.encoder.encode(body).byteLength;
      case "number":
      case "boolean":
        return this.encoder.encode(String(body)).byteLength;
      case "object":
        return this.encoder.encode(JSON.stringify(body)).byteLength;
      default:
        return 0;
    }
  }
};

// src/torrent-signaller.ts
var TorrentSignaller = class {
  ws;
  utils = new TorrentUtils();
  identifier = this.utils.random_string();
  url;
  token;
  on_message;
  constructor() {
    this.url = this.get_ws_url();
  }
  async connect() {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) resolve();
      if (this.url) {
        this.ws = new WebSocket(this.url);
        if (this.ws) {
          this.ws.onerror = () => reject();
          this.ws.onopen = () => {
            const ident = { type: "SIGNALLER", identifier: this.identifier };
            if (this.ws && this.ws.readyState === WebSocket.OPEN)
              this.ws.send(JSON.stringify(ident));
            resolve();
          };
          this.ws.onmessage = (ev) => this._handle_ws_message(ev.data);
          this.ws.onclose = () => {
            this.ws = void 0;
          };
        }
      }
    });
  }
  send(msg) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new TorrentError("TorrentSignaller not connected");
    }
    this.ws.send(JSON.stringify(msg));
  }
  close() {
    this.ws?.close();
    this.ws = void 0;
  }
  _handle_ws_message(raw) {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (this.on_message) this.on_message(parsed);
    } catch (e) {
      throw new TorrentError(`Invalid signalling message: ${raw}`);
    }
  }
  get_ws_url() {
    const port = 32625;
    const is_secure = window.location.protocol === "https:";
    const host = window.location.hostname;
    return `${is_secure ? "wss" : "ws"}://${host}:${port}/ws`;
  }
};

// src/torrent-peer.ts
var TorrentPeer = class {
  // map of remote peer id -> TorrentPeerEntry { RTCPeerConnection, RTCDataChannel, TorrentBrokerBindings }
  peers = /* @__PURE__ */ new Map();
  // map [seeder_id, seeder_name] -> [furrow_id, furrow_name, routing_key][]
  broker_bindings = /* @__PURE__ */ new Map();
  // map emittable events to a set of function
  _events = /* @__PURE__ */ new Map();
  signaller;
  utils = new TorrentUtils();
  identifier;
  constructor(signaller) {
    this.signaller = signaller ?? new TorrentSignaller();
    this.identifier =
      (this.signaller && this.signaller.identifier) ||
      this.utils.random_string();
    this.signaller.on_message = (m) => this._handle_signal_message(m);
    this.signaller
      .connect()
      .then(() => {
        try {
          const hello_broadcast = {
            type: "HELO",
            from: this.identifier,
          };
          this.signaller.send(hello_broadcast);
        } catch (e) {
          console.warn("failed to send hello via signaller", e);
        }
      })
      .catch((err) => {
        console.warn("signaller connect failed", err);
      });
  }
  register_remote_binding(seeder, furrow) {
    this._bind_seeder_or_furrow(seeder, furrow);
    const control = {
      type: "ANNOUNCE_BIND",
      peer_id: this.identifier,
      seeder,
      furrow,
    };
    this._emit("BIND", { seeder, furrow });
    this._broadcast_control(control);
  }
  unregister_remote_binding(seeder, furrow) {
    this._unbind_seeder_or_furrow(seeder, furrow);
    const control = {
      type: "ANNOUNCE_UNBIND",
      peer_id: this.identifier,
      seeder,
      furrow,
    };
    this._emit("UNBIND", { seeder, furrow });
    this._broadcast_control(control);
  }
  publish(msg) {
    const publish_msg = {
      body: msg.message?.body,
      properties: msg.message?.properties,
      on_ack: msg.message?.on_ack,
    };
    const control = {
      type: "PUBLISH",
      peer_id: this.identifier,
      seeder: msg.seeder,
      furrow: msg?.furrow,
      message: publish_msg,
    };
    this._handle_publish(control);
  }
  close_peer(remote_id) {
    const entry = this.peers.get(remote_id);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch (e) {}
    this.peers.delete(remote_id);
    this._emit("PEER_DISCONNECTED", { peer_id: remote_id });
  }
  on(event, handler) {
    if (typeof event === "object") {
      for (const [evt, fn] of Object.entries(event)) {
        this.on(evt, fn);
      }
      return;
    }
    if (!handler) {
      throw new TorrentError("Handler must be provided for on(event, handler)");
    }
    if (!this._events.has(event)) {
      this._events.set(event, /* @__PURE__ */ new Set());
    }
    this._events.get(event).add(handler);
  }
  find(seeder, furrow) {
    const control = {
      type: "FIND",
      peer_id: this.identifier,
      seeder,
      furrow,
    };
    this._broadcast_control(control);
  }
  _create_peer_connection(remote_id, create_dc = false) {
    const existing = this.peers.get(remote_id);
    if (existing) return existing;
    const pc = new RTCPeerConnection();
    let dc;
    if (create_dc) {
      dc = pc.createDataChannel(this.utils.random_string());
      this._attach_dc_handlers(dc, remote_id);
    }
    pc.ondatachannel = (ev) => {
      const channel = ev.channel;
      this._attach_dc_handlers(channel, remote_id);
      const e = this.peers.get(remote_id);
      if (e) e.dc = channel;
      else {
        this.peers.set(remote_id, {
          pc,
          dc: channel,
        });
        const created = this.peers.get(remote_id);
        created.ice_queue = created.ice_queue ?? [];
        created.making_offer = created.making_offer ?? false;
        created.israp = created.israp ?? false;
      }
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        const cand_msg = {
          type: "ICE",
          from: this.identifier,
          to: remote_id,
          candidate: ev.candidate.toJSON(),
        };
        try {
          this.signaller.send(cand_msg);
        } catch (e) {
          console.warn("failed to send ice candidate via signaller", e);
        }
      }
    };
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") {
      } else if (
        state === "disconnected" ||
        state === "failed" ||
        state === "closed"
      ) {
        this._emit("PEER_DISCONNECTED", { peer_id: remote_id });
      }
    };
    const entry = { pc, dc };
    entry.ice_queue = [];
    entry.making_offer = false;
    entry.israp = false;
    this.peers.set(remote_id, entry);
    return entry;
  }
  _attach_dc_handlers(dc, remote_id) {
    dc.onopen = () => {
      const entry = this.peers.get(remote_id);
      if (entry) entry.dc = dc;
      for (const [seeder, furrow_set] of this.broker_bindings) {
        const [seeder_id, seeder_name] = seeder;
        const announce = {
          type: "ANNOUNCE_BIND",
          peer_id: this.identifier,
          seeder: { id: seeder_id, name: seeder_name },
        };
        if (furrow_set.size > 0) {
          for (const [furrow_id, furrow_name, furrow_rkey] of furrow_set) {
            const announce_with_furrow = {
              ...announce,
              furrow: {
                id: furrow_id,
                name: furrow_name,
                routing_key: furrow_rkey,
              },
            };
            try {
              dc.send(JSON.stringify(announce_with_furrow));
            } catch (e) {
              console.warn("Failed to send announce for furrow", e);
            }
          }
        } else {
          try {
            dc.send(JSON.stringify(announce));
          } catch (e) {
            console.warn(
              "Failed to send announce for seeder without furrows",
              e,
            );
          }
        }
      }
      this._emit("PEER_CONNECTED", { peer_id: remote_id, dc });
    };
    dc.onmessage = (ev) => {
      try {
        const parsed =
          typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
        this._handle_control_message(parsed, remote_id);
      } catch (e) {
        console.warn("invalid control message from dc", ev.data);
      }
    };
    dc.onclose = () => {
      this._emit("PEER_DISCONNECTED", { peer_id: remote_id });
      const entry = this.peers.get(remote_id);
      if (entry) entry.dc = void 0;
    };
  }
  _handle_signal_message(msg) {
    if (msg.type !== "SIGNALLER" && msg.from === this.identifier) return;
    switch (msg.type) {
      case "HELO":
        return this._handle_helo(msg);
      case "HIHI":
        return this._handle_hihi(msg);
      case "OFFER":
        return this._handle_offer(msg);
      case "ANSWER":
        return this._handle_answer(msg);
      case "ICE":
        return this._handle_ice(msg);
      default:
        return;
    }
  }
  async _initiate_connection_to_peer(remote_id) {
    const i_am_offerer = this.identifier.localeCompare(remote_id) > 0;
    const entry = this._create_peer_connection(remote_id, i_am_offerer);
    const pc = entry.pc;
    if (!i_am_offerer) {
      return;
    }
    try {
      entry.making_offer = true;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const msg = {
        type: "OFFER",
        from: this.identifier,
        to: remote_id,
        sdp: offer,
      };
      try {
        this.signaller.send(msg);
      } catch (e) {
        console.warn("failed to send offer via signaller", e);
      }
    } catch (e) {
      console.warn("failed while creating/sending offer", e);
    } finally {
      entry.making_offer = false;
    }
  }
  async _handle_offer(msg) {
    const remote_id = msg.from;
    if (msg.to && msg.to !== this.identifier) return;
    let entry = this.peers.get(remote_id);
    if (!entry) {
      entry = this._create_peer_connection(remote_id, false);
    }
    const pc = entry.pc;
    const offerCollision =
      entry.making_offer === true || pc.signalingState !== "stable";
    if (offerCollision) {
      try {
        await pc.setLocalDescription({ type: "rollback" });
      } catch (e) {
        console.warn("rollback failed during offer handling", e);
      }
    }
    try {
      await pc.setRemoteDescription(msg.sdp);
      if (entry.ice_queue && entry.ice_queue.length) {
        for (const c of entry.ice_queue) {
          try {
            if (c) await pc.addIceCandidate(c);
          } catch (err) {
            console.warn(
              "queued ice failed to add (during offer handling)",
              err,
            );
          }
        }
        entry.ice_queue = [];
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      const resp = {
        type: "ANSWER",
        from: this.identifier,
        to: remote_id,
        sdp: answer,
      };
      try {
        this.signaller.send(resp);
      } catch (e) {
        console.warn("failed to send answer via signaller", e);
      }
    } catch (e) {
      console.warn("failed to process offer", e);
    }
  }
  async _handle_answer(msg) {
    const remote_id = msg.from;
    const entry = this.peers.get(remote_id);
    if (!entry) return;
    try {
      const pc = entry.pc;
      if (
        pc.signalingState === "have-local-offer" ||
        pc.signalingState === "stable"
      ) {
        await pc.setRemoteDescription(msg.sdp);
        if (entry.ice_queue && entry.ice_queue.length) {
          for (const c of entry.ice_queue) {
            try {
              if (c) await pc.addIceCandidate(c);
            } catch (err) {
              console.warn(
                "queued ice failed to add (during answer handling)",
                err,
              );
            }
          }
          entry.ice_queue = [];
        }
      } else {
        try {
          await pc.setRemoteDescription(msg.sdp);
          if (entry.ice_queue && entry.ice_queue.length) {
            for (const c of entry.ice_queue) {
              try {
                if (c) await pc.addIceCandidate(c);
              } catch (err) {
                console.warn("queued ice failed (fallback answer path)", err);
              }
            }
            entry.ice_queue = [];
          }
        } catch (e) {
          console.warn("failed to apply remote answer", e);
        }
      }
    } catch (e) {
      console.warn("failed to apply remote answer", e);
    }
  }
  async _handle_ice(msg) {
    const remote_id = msg.from;
    const entry = this.peers.get(remote_id);
    if (!entry) return;
    try {
      const pc = entry.pc;
      const candidate_init = msg.candidate;
      const remote_desc = pc.remoteDescription;
      const remote_desc_applied = !!(remote_desc && remote_desc.type);
      if (!remote_desc_applied) {
        entry.ice_queue = entry.ice_queue ?? [];
        entry.ice_queue.push(candidate_init);
        return;
      }
      await pc.addIceCandidate(candidate_init);
    } catch (e) {
      console.warn("failed to add remote ice candidate", e);
    }
  }
  // Move all control traffic to DCs only. WebSocket signaling is used only for HELO/OFFER/ANSWER/ICE.
  _broadcast_control(control, to_peer_id) {
    if (to_peer_id) {
      const targeted = this.peers.get(to_peer_id);
      if (targeted?.dc && targeted.dc.readyState === "open") {
        try {
          targeted.dc.send(JSON.stringify(control));
        } catch (e) {
          console.warn("failed to send control to target peer", e);
        }
      }
      return;
    }
    for (const [, entry] of this.peers) {
      if (entry.dc && entry.dc.readyState === "open") {
        try {
          entry.dc.send(JSON.stringify(control));
        } catch (e) {
          console.warn("failed to broadcast control to peer", e);
        }
      }
    }
  }
  _handle_control_message(control, from_peer_id) {
    const peer = this.peers.get(from_peer_id ?? control.peer_id);
    if (peer && !peer.bb) peer.bb = /* @__PURE__ */ new Map();
    switch (control.type) {
      case "ANNOUNCE_BIND": {
        if (!peer?.bb) break;
        const seeder_key = [control.seeder.id, control.seeder.name];
        let furrow_set = peer.bb.get(seeder_key);
        if (!furrow_set) {
          furrow_set = /* @__PURE__ */ new Set();
          peer.bb.set(seeder_key, furrow_set);
        }
        if (control.furrow?.id && control.furrow?.name) {
          const furrowKey = [
            control.furrow.id,
            control.furrow.name,
            control.furrow.routing_key ?? from_peer_id ?? control.peer_id,
          ];
          furrow_set.add(furrowKey);
        }
        this._emit("PEER_BIND", {
          seeder: control.seeder,
          furrow: control.furrow,
          peer_id: from_peer_id,
        });
        break;
      }
      case "ANNOUNCE_UNBIND": {
        if (!peer?.bb) break;
        const seeder_key = [control.seeder.id, control.seeder.name];
        let furrow_set = peer.bb.get(seeder_key);
        if (!furrow_set && control.furrow) break;
        if (control.furrow?.id && control.furrow?.name) {
          const furrowKey = [
            control.furrow.id,
            control.furrow.name,
            control.furrow.routing_key ?? from_peer_id ?? control.peer_id,
          ];
          furrow_set?.delete(furrowKey);
        }
        if (!control.furrow) {
          peer.bb.delete(seeder_key);
        }
        this._emit("PEER_UNBIND", {
          seeder: control.seeder,
          furrow: control.furrow,
          peer_id: from_peer_id,
        });
        break;
      }
      case "PUBLISH": {
        this._handle_receive(control);
        break;
      }
      case "ACK": {
        this._emit("ACK", {
          message_id: control.message_id,
          peer_id: from_peer_id,
        });
        break;
      }
      case "FIND": {
        this._search_seeder_or_furrow(control, from_peer_id);
        break;
      }
      case "FOUND": {
        this._emit("FOUND", {
          seeder: control.seeder,
          furrow: control?.furrow,
          peer_id: from_peer_id,
        });
        this.register_remote_binding(control.seeder, control?.furrow);
        break;
      }
      case "NOT_FOUND": {
        this._emit("NOT_FOUND", { seeder: control.seeder });
        break;
      }
    }
  }
  // handle publishing locally (and optionally broadcasting if desired)
  _handle_publish(msg) {
    this._broadcast_control(msg);
    this._emit("PUBLISH", msg);
  }
  _handle_receive(msg) {
    const routing_key = msg.message?.properties?.routing_key ?? "";
    if (!routing_key || routing_key === this.identifier) {
      const tmsg = new TorrentMessage(msg.message?.body ?? null);
      tmsg.properties = msg.message?.properties ?? {};
      this._emit("MESSAGE_RECEIVE", msg);
    }
    let furrow;
    for (const [seeder_entry, furrow_set] of this.broker_bindings) {
      const [, real_seeder_name] = seeder_entry;
      if (real_seeder_name !== msg.seeder.name) continue;
      if (msg?.furrow) {
        const req_furrow_name = msg.furrow.name;
        for (const [
          real_furrow_id,
          real_furrow_name,
          furrow_routing_key,
        ] of furrow_set) {
          if (
            real_furrow_name === req_furrow_name &&
            routing_key === furrow_routing_key
          ) {
            furrow = { id: real_furrow_id, name: real_furrow_name };
          }
        }
      }
    }
    if (msg?.furrow && furrow) this._emit("MESSAGE_RECEIVE", msg);
  }
  _handle_helo(msg) {
    if (msg.type === "HELO" && msg.from) {
      const from = msg.from;
      if (from === this.identifier) return;
      if (this.peers.has(from)) return;
      if (msg.from !== this.identifier) {
        const hello_broadcast = {
          type: "HIHI",
          from: this.identifier,
          to: msg.from,
        };
        this.signaller.send(hello_broadcast);
      }
      this._initiate_connection_to_peer(from).catch((e) =>
        console.warn("failed to initiate connection", e),
      );
      return;
    }
  }
  _handle_hihi(msg) {
    if (msg.type !== "HIHI") return;
    const from = msg.from;
    if (from === this.identifier) return;
    if (msg.to !== this.identifier) return;
    this._initiate_connection_to_peer(from);
  }
  _search_seeder_or_furrow(control, from_peer_id) {
    if (control.type !== "FIND") return;
    const fnd_msg = {
      type: "FOUND",
      peer_id: this.identifier,
      seeder: void 0,
      // fill in later
    };
    for (const [seeder_entry, furrow_set] of this.broker_bindings) {
      const [real_seeder_id, real_seeder_name] = seeder_entry;
      if (real_seeder_name !== control.seeder.name) continue;
      fnd_msg.seeder = {
        id: real_seeder_id,
        name: real_seeder_name,
      };
      if (control.furrow) {
        const req_furrow_name = control.furrow.name;
        for (const [real_furrow_id, real_furrow_name] of furrow_set) {
          if (real_furrow_name === req_furrow_name) {
            fnd_msg.furrow = {
              id: real_furrow_id,
              name: real_furrow_name,
            };
          }
        }
      }
    }
    if (from_peer_id) {
      this._broadcast_control(fnd_msg, from_peer_id);
    } else {
      this._broadcast_control(fnd_msg);
    }
  }
  _bind_seeder_or_furrow(seeder, furrow) {
    const seeder_key = [seeder.id, seeder.name];
    let furrow_set = this.broker_bindings.get(seeder_key);
    if (!furrow_set) {
      furrow_set = /* @__PURE__ */ new Set();
      this.broker_bindings.set(seeder_key, furrow_set);
    }
    if (furrow?.id && furrow?.name) {
      const furrowKey = [
        furrow.id,
        furrow.name,
        furrow.routing_key ?? this.identifier,
      ];
      furrow_set.add(furrowKey);
    }
  }
  _unbind_seeder_or_furrow(seeder, furrow) {
    const seeder_key = [seeder.id, seeder.name];
    let furrow_set = this.broker_bindings.get(seeder_key);
    if (!furrow_set && furrow) return;
    if (furrow?.id && furrow?.name) {
      const furrowKey = [
        furrow.id,
        furrow.name,
        furrow.routing_key ?? this.identifier,
      ];
      furrow_set?.delete(furrowKey);
      return;
    }
    this.broker_bindings.delete(seeder_key);
  }
  _emit(event, payload) {
    const handlers = this._events.get(event);
    if (!handlers) return;
    for (const h of handlers) {
      try {
        h(payload);
      } catch (err) {
        console.warn("Error in event handler for", event, err);
      }
    }
  }
};

// src/torrent-broker.ts
var TorrentBroker = class {
  seeders = [];
  rtc_client;
  rtc_connected = false;
  constructor() {
    return this;
  }
  async connect() {
    this.rtc_client = new TorrentPeer();
    this.rtc_client.on({
      PEER_CONNECTED: () => (this.rtc_connected = true),
      PEER_DISCONNECTED: () => (this.rtc_connected = false),
    });
  }
  seeder(arg1, arg2) {
    if (!this.rtc_connected)
      throw new TorrentError("You must connect to an RTC client");
    if (!this.rtc_client) throw new TorrentError("No RTC client");
    let name;
    let options;
    if (typeof arg1 === "string") {
      name = arg1;
      if (arg2 && typeof arg2 === "object") options = arg2;
    } else if (arg1 && typeof arg1 === "object") {
      options = arg1;
      if (typeof arg2 === "string") name = arg2;
    }
    const seeder = new TorrentSeeder(name, options, this.rtc_client);
    this.seeders.push(seeder);
    return seeder;
  }
};
export {
  TorrentBroker,
  TorrentError,
  TorrentFurrow,
  TorrentMessage,
  TorrentPeer,
  TorrentSeeder,
  TorrentSignaller,
};
