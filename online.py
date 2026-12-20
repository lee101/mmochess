"""Online play: in-memory rooms relayed over WebSockets.

The chess rules run in the browser (static/js/game.js). The server is a small
authoritative relay: it hands out seats (with a reconnect token), enforces turn
order and move sequence numbers, and keeps the move log so a reconnecting or
late-joining client can replay the game. Rooms live in process memory, which is
fine for the single uvicorn worker prod runs.
"""
import asyncio
import secrets
import string
import time

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

router = APIRouter()

MODES = {'classic1v1': 2}
ROOM_TTL = 6 * 3600
MAX_ROOMS = 5000
MAX_MOVES = 4000
CODE_ALPHABET = ''.join(c for c in string.ascii_uppercase + string.digits if c not in 'O0I1L')


class Room:
    def __init__(self, code, mode):
        self.code = code
        self.mode = mode
        self.num_seats = MODES[mode]
        self.tokens = {}       # seat -> token
        self.sockets = {}      # seat -> websocket (seat 0 = spectators, kept in a list)
        self.spectators = []
        self.moves = []        # [{'from': [y, x], 'to': [y, x], 'seat': n}]
        self.over = False
        self.rematch = set()
        self.touched = time.time()
        self.lock = asyncio.Lock()

    def seat_of(self, ws):
        return next((s for s, w in self.sockets.items() if w is ws), 0)

    def connected(self):
        return sorted(s for s in self.sockets)

    def turn_seat(self):
        # 1v1: seats alternate; game.js has no passes in 2-player mode.
        return len(self.moves) % self.num_seats + 1

    def claim(self, token):
        for seat, t in self.tokens.items():
            if token and secrets.compare_digest(t, token):
                return seat, t
        for seat in range(1, self.num_seats + 1):
            if seat not in self.tokens:
                t = secrets.token_urlsafe(16)
                self.tokens[seat] = t
                return seat, t
        return 0, None  # room full: spectate

    def state(self, seat, token):
        return {'t': 'state', 'code': self.code, 'mode': self.mode, 'seat': seat, 'token': token,
                'seats': self.num_seats, 'connected': self.connected(), 'moves': self.moves}

    async def broadcast(self, msg, skip=None):
        targets = list(self.sockets.values()) + list(self.spectators)
        for ws in targets:
            if ws is skip:
                continue
            try:
                await ws.send_json(msg)
            except Exception:
                pass


ROOMS = {}


def _gc():
    now = time.time()
    for code in [c for c, r in ROOMS.items() if now - r.touched > ROOM_TTL and not r.sockets]:
        del ROOMS[code]


def new_code():
    while True:
        code = ''.join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        if code not in ROOMS:
            return code


@router.post('/api/rooms')
async def create_room(mode: str = 'classic1v1'):
    if mode not in MODES:
        return JSONResponse({'error': 'unknown mode'}, status_code=400)
    _gc()
    if len(ROOMS) >= MAX_ROOMS:
        return JSONResponse({'error': 'server busy'}, status_code=503)
    code = new_code()
    ROOMS[code] = Room(code, mode)
    return {'code': code, 'mode': mode, 'url': f'/online/{code}'}


@router.get('/api/rooms/{code}')
async def room_info(code: str):
    room = ROOMS.get(code.upper())
    if not room:
        return JSONResponse({'error': 'not found'}, status_code=404)
    return {'code': room.code, 'mode': room.mode, 'seats': room.num_seats,
            'taken': len(room.tokens), 'connected': room.connected(), 'moves': len(room.moves)}


def _valid_pos(p):
    return (isinstance(p, list) and len(p) == 2 and all(isinstance(v, int) and 0 <= v < 64 for v in p))


@router.websocket('/ws/rooms/{code}')
async def room_socket(ws: WebSocket, code: str):
    await ws.accept()
    room = ROOMS.get(code.upper())
    if not room:
        await ws.send_json({'t': 'error', 'error': 'not_found'})
        await ws.close()
        return
    seat = 0
    try:
        hello = await asyncio.wait_for(ws.receive_json(), timeout=10)
        async with room.lock:
            seat, token = room.claim(hello.get('token') if isinstance(hello, dict) else None)
            if seat:
                old = room.sockets.get(seat)
                room.sockets[seat] = ws
                if old is not None and old is not ws:
                    try:
                        await old.close(code=4000)
                    except Exception:
                        pass
            else:
                room.spectators.append(ws)
            room.touched = time.time()
            await ws.send_json(room.state(seat, token))
            await room.broadcast({'t': 'presence', 'connected': room.connected()}, skip=ws)

        while True:
            msg = await ws.receive_json()
            if not isinstance(msg, dict):
                continue
            kind = msg.get('t')
            room.touched = time.time()
            seat = room.seat_of(ws)
            if kind == 'hello':  # resync request
                await ws.send_json(room.state(seat, room.tokens.get(seat)))
            elif kind == 'ping':
                await ws.send_json({'t': 'pong', 'id': msg.get('id')})
            elif kind == 'move':
                async with room.lock:
                    ok = (seat and not room.over
                          and seat == room.turn_seat() and msg.get('seq') == len(room.moves)
                          and _valid_pos(msg.get('from')) and _valid_pos(msg.get('to'))
                          and len(room.moves) < MAX_MOVES)
                    if not ok:
                        await ws.send_json({**room.state(seat, room.tokens.get(seat)), 'rejected': True})
                        continue
                    mv = {'from': msg['from'], 'to': msg['to'], 'seat': seat}
                    room.moves.append(mv)
                    room.rematch.clear()
                    await room.broadcast({'t': 'move', 'seq': len(room.moves) - 1, **mv})
            elif kind == 'over':
                room.over = True
            elif kind == 'rematch' and seat:
                async with room.lock:
                    room.rematch.add(seat)
                    if len(room.rematch) >= len(room.connected()) or room.over:
                        # swap colours so the other player opens next game
                        if room.num_seats == 2 and len(room.tokens) == 2:
                            room.tokens = {1: room.tokens[2], 2: room.tokens[1]}
                            room.sockets = {3 - s: w for s, w in room.sockets.items()}
                        room.moves = []
                        room.over = False
                        room.rematch.clear()
                        for s, w in list(room.sockets.items()):
                            try:
                                await w.send_json(room.state(s, room.tokens.get(s)))
                            except Exception:
                                pass
                    else:
                        await room.broadcast({'t': 'rematch_requested', 'seat': seat})
            elif kind == 'chat':
                text = str(msg.get('text', ''))[:200]
                if text and seat:
                    await room.broadcast({'t': 'chat', 'seat': seat, 'text': text})
    except (WebSocketDisconnect, asyncio.TimeoutError, RuntimeError, ValueError):
        pass
    finally:
        async with room.lock:
            for s, w in list(room.sockets.items()):
                if w is ws:
                    del room.sockets[s]
            if ws in room.spectators:
                room.spectators.remove(ws)
            room.touched = time.time()
        await room.broadcast({'t': 'presence', 'connected': room.connected()})
