import os
import tempfile
import unittest

os.environ.setdefault('DATABASE_PATH', os.path.join(tempfile.mkdtemp(), 'mmochess-test.db'))

from fastapi.testclient import TestClient

import main
import online


def join(client, code, token=None):
    ws = client.websocket_connect(f'/ws/rooms/{code}')
    sock = ws.__enter__()
    sock.send_json({'t': 'hello', 'token': token})
    state = sock.receive_json()
    return ws, sock, state


class OnlineRoomTest(unittest.TestCase):
    def setUp(self):
        online.ROOMS.clear()
        self.client = TestClient(main.app)

    def create(self):
        r = self.client.post('/api/rooms?mode=classic1v1')
        self.assertEqual(r.status_code, 200)
        return r.json()['code']

    def test_pages_render(self):
        code = self.create()
        self.assertEqual(self.client.get(f'/online/{code}').status_code, 200)
        self.assertEqual(self.client.get('/online').status_code, 200)

    def test_unknown_mode_and_room(self):
        self.assertEqual(self.client.post('/api/rooms?mode=nope').status_code, 400)
        self.assertEqual(self.client.get('/api/rooms/ZZZZZZ').status_code, 404)

    def test_two_players_alternate_and_relay(self):
        code = self.create()
        w1, a, sa = join(self.client, code)
        self.assertEqual(sa['seat'], 1)
        w2, b, sb = join(self.client, code)
        self.assertEqual(sb['seat'], 2)
        self.assertEqual(a.receive_json(), {'t': 'presence', 'connected': [1, 2]})

        # black may not move first
        b.send_json({'t': 'move', 'seq': 0, 'from': [1, 6], 'to': [3, 6]})
        rej = b.receive_json()
        self.assertTrue(rej['rejected'])
        self.assertEqual(rej['moves'], [])

        a.send_json({'t': 'move', 'seq': 0, 'from': [12, 6], 'to': [10, 6]})
        for s in (a, b):
            m = s.receive_json()
            self.assertEqual(m, {'t': 'move', 'seq': 0, 'from': [12, 6], 'to': [10, 6], 'seat': 1})

        # stale sequence number is rejected
        b.send_json({'t': 'move', 'seq': 0, 'from': [1, 6], 'to': [3, 6]})
        self.assertTrue(b.receive_json()['rejected'])
        b.send_json({'t': 'move', 'seq': 1, 'from': [1, 6], 'to': [3, 6]})
        self.assertEqual(a.receive_json()['seat'], 2)
        self.assertEqual(b.receive_json()['seq'], 1)

        b.send_json({'t': 'ping', 'id': 7})
        self.assertEqual(b.receive_json(), {'t': 'pong', 'id': 7})
        w1.__exit__(None, None, None)
        w2.__exit__(None, None, None)

    def test_reconnect_with_token_gets_same_seat_and_moves(self):
        code = self.create()
        w1, a, sa = join(self.client, code)
        a.send_json({'t': 'move', 'seq': 0, 'from': [12, 6], 'to': [10, 6]})
        a.receive_json()
        w1.__exit__(None, None, None)
        w3, c, sc = join(self.client, code, token=sa['token'])
        self.assertEqual(sc['seat'], 1)
        self.assertEqual(len(sc['moves']), 1)
        w3.__exit__(None, None, None)

    def test_third_visitor_spectates(self):
        code = self.create()
        w1, a, _ = join(self.client, code)
        w2, b, _ = join(self.client, code)
        w3, c, sc = join(self.client, code)
        self.assertEqual(sc['seat'], 0)
        c.send_json({'t': 'move', 'seq': 0, 'from': [12, 6], 'to': [10, 6]})
        self.assertTrue(c.receive_json()['rejected'])
        for w in (w1, w2, w3):
            w.__exit__(None, None, None)

    def test_rematch_resets_and_swaps_colours(self):
        code = self.create()
        w1, a, sa = join(self.client, code)
        w2, b, sb = join(self.client, code)
        a.receive_json()  # presence
        a.send_json({'t': 'move', 'seq': 0, 'from': [12, 6], 'to': [10, 6]})
        a.receive_json(); b.receive_json()
        a.send_json({'t': 'rematch'})
        self.assertEqual(a.receive_json()['t'], 'rematch_requested')
        self.assertEqual(b.receive_json()['t'], 'rematch_requested')
        b.send_json({'t': 'rematch'})
        na, nb = a.receive_json(), b.receive_json()
        self.assertEqual((na['seat'], nb['seat']), (2, 1))
        self.assertEqual(na['moves'], [])
        # the new white (old seat 2) opens
        b.send_json({'t': 'move', 'seq': 0, 'from': [12, 6], 'to': [10, 6]})
        self.assertEqual(a.receive_json()['seat'], 1)
        w1.__exit__(None, None, None)
        w2.__exit__(None, None, None)


if __name__ == '__main__':
    unittest.main()
