// Present the same connection events to the lobby for both transports.
window.GTA = window.GTA || {};
GTA.PythonRelay = (() => {
  class Events {
    constructor() {
      this.handlers = new Map();
    }
    on(name, fn) {
      if (!this.handlers.has(name)) this.handlers.set(name, []);
      this.handlers.get(name).push(fn);
    }
    emit(name, value) {
      for (const fn of this.handlers.get(name) || []) fn(value);
    }
  }

  class Link extends Events {
    constructor(relay, peer) {
      super();
      this.peer = peer;
      this.relay = relay;
      this.dataChannel = relay.socket;
      this.open = true;
    }
    send(data) {
      if (this.open) this.relay.send({op:'data', to:this.peer, data});
    }
    close(notify = true) {
      if (!this.open) return;
      this.open = false;
      this.relay.links.delete(this.peer);
      if (notify) this.relay.send({op:'close', to:this.peer});
      this.emit('close');
    }
  }

  return class PythonRelay extends Events {
    constructor(address, code, hosting, hostId) {
      super();
      this.url = new URL(address);
      if (!['ws:', 'wss:'].includes(this.url.protocol)) throw Error('Use ws:// or wss:// for the Python server.');
      this.code = code;
      this.hosting = hosting;
      this.hostId = hostId;
      this.links = new Map();
      this.reconnect();
    }
    reconnect() {
      if (this.destroyed) return;
      const socket = this.socket = new WebSocket(this.url.href);
      socket.onopen = () => this.send({op:this.hosting?'host':'join', code:this.code});
      socket.onmessage = event => {
        if (this.destroyed || socket !== this.socket) return;
        const packet = JSON.parse(event.data);
        const id = this.hosting ? packet.peer : this.hostId;
        switch (packet.op) {
          case 'ready':
            this.disconnected = false;
            this.emit('open', this.hosting ? this.hostId : packet.peer);
            break;
          case 'joined':
            if (this.hosting) this.emit('connection', this.connect(id));
            break;
          case 'data':
            this.links.get(id)?.emit('data', packet.data);
            break;
          case 'left':
            this.links.get(id)?.close(false);
            break;
          case 'error':
            this.emit('error', {type:packet.reason});
            break;
        }
      };
      socket.onclose = () => {
        if (this.destroyed || socket !== this.socket) return;
        this.disconnected = true;
        for (const link of this.links.values()) link.close(false);
        this.emit('disconnected');
      };
    }
    connect(id) {
      const link = new Link(this, id);
      this.links.set(id, link);
      queueMicrotask(() => { if (link.open) link.emit('open'); });
      return link;
    }
    send(packet) {
      if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(packet));
    }
    destroy() {
      this.destroyed = true;
      this.socket.close();
      for (const link of this.links.values()) link.close(false);
    }
  };
})();
