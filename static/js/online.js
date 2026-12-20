// Online 1v1: WebSocket session to /ws/rooms/<code> (see online.py).
// The server relays moves and enforces turn + sequence; game.js applies them.
window.OnlineSession = (function () {
    "use strict";

    function tokenKey(code) { return 'mmochess-room-' + code; }

    function Session(code, handlers) {
        var s = this;
        s.code = code;
        s.handlers = handlers;
        s.seat = 0;
        s.applied = 0;          // moves applied locally (own + remote)
        s.connected = [];
        s.latency = null;
        s.closed = false;
        s.retry = 0;
        s.pings = {};
        s.connect();
        s.pingTimer = setInterval(function () { s.ping(); }, 5000);
    }

    Session.prototype.url = function () {
        return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/rooms/' + this.code;
    };

    Session.prototype.connect = function () {
        var s = this;
        if (s.closed) return;
        var ws;
        try { ws = new WebSocket(s.url()); } catch (e) { return s.reconnectLater(); }
        s.ws = ws;
        s.status('connecting');
        ws.onopen = function () {
            s.retry = 0;
            var token = null;
            try { token = localStorage.getItem(tokenKey(s.code)); } catch (e) {}
            ws.send(JSON.stringify({t: 'hello', token: token}));
            s.ping();
        };
        ws.onmessage = function (ev) {
            var msg;
            try { msg = JSON.parse(ev.data); } catch (e) { return; }
            s.onMessage(msg);
        };
        ws.onclose = function (ev) {
            if (s.ws !== ws) return;
            s.ws = null;
            if (ev.code === 4000) {           // same seat opened in another tab
                s.closed = true;
                s.status('replaced');
                return;
            }
            s.reconnectLater();
        };
        ws.onerror = function () {};
    };

    Session.prototype.reconnectLater = function () {
        var s = this;
        if (s.closed) return;
        s.status('reconnecting');
        var delay = Math.min(8000, 500 * Math.pow(2, s.retry++));
        setTimeout(function () { s.connect(); }, delay);
    };

    Session.prototype.send = function (msg) {
        if (this.ws && this.ws.readyState === 1) {
            this.ws.send(JSON.stringify(msg));
            return true;
        }
        return false;
    };

    Session.prototype.ping = function () {
        var id = Math.floor(Math.random() * 1e9);
        this.pings[id] = performance.now();
        this.send({t: 'ping', id: id});
    };

    Session.prototype.status = function (st) {
        this.state = st;
        if (this.handlers.status) this.handlers.status(st, this);
    };

    Session.prototype.onMessage = function (msg) {
        var s = this;
        if (msg.t === 'state') {
            s.seat = msg.seat;
            if (msg.token) {
                try { localStorage.setItem(tokenKey(s.code), msg.token); } catch (e) {}
            }
            s.connected = msg.connected || [];
            s.applied = msg.moves.length;
            s.status('open');
            s.handlers.state(msg, s);
        } else if (msg.t === 'move') {
            if (msg.seq < s.applied) return;           // echo of our own move
            if (msg.seq > s.applied) { s.send({t: 'hello'}); return; }
            s.applied++;
            s.handlers.move(msg, s);
        } else if (msg.t === 'presence') {
            s.connected = msg.connected || [];
            s.status(s.state);
        } else if (msg.t === 'pong') {
            var t0 = s.pings[msg.id];
            delete s.pings[msg.id];
            if (t0) {
                s.latency = Math.round(performance.now() - t0);
                s.status(s.state);
            }
        } else if (msg.t === 'rematch_requested') {
            if (s.handlers.rematchRequested) s.handlers.rematchRequested(msg.seat, s);
        } else if (msg.t === 'error') {
            s.closed = true;
            s.status('not_found');
        }
    };

    Session.prototype.sendMove = function (from, to) {
        var seq = this.applied;
        this.applied++;
        if (!this.send({t: 'move', seq: seq, from: from, to: to})) {
            // offline: the reconnect "state" message will roll the board back to the server's log
            this.status('reconnecting');
        }
    };

    Session.prototype.opponentOnline = function () {
        var s = this;
        return s.seat ? s.connected.some(function (x) { return x !== s.seat; }) : s.connected.length >= 2;
    };

    Session.prototype.close = function () {
        this.closed = true;
        clearInterval(this.pingTimer);
        if (this.ws) {
            var ws = this.ws;
            this.ws = null;
            try { ws.close(); } catch (e) {}
        }
    };

    return Session;
})();
