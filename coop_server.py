"""WebSocket relay for the game's host-authoritative co-op lobbies."""

import argparse
import asyncio
import json
import re
import secrets
from dataclasses import dataclass, field

from websockets.asyncio.server import ServerConnection, serve
from websockets.exceptions import ConnectionClosed


@dataclass
class Room:
    host: ServerConnection
    guests: dict[str, ServerConnection] = field(default_factory=dict)


rooms: dict[str, Room] = {}


async def send(socket, **packet):
    await socket.send(json.dumps(packet, separators=(',', ':')))


async def host_room(socket, code):
    if code in rooms:
        await send(socket, op='error', reason='unavailable-id')
        return
    room = rooms[code] = Room(socket)
    try:
        await send(socket, op='ready')
        async for raw in socket:
            packet = json.loads(raw)
            if not isinstance(packet, dict) or not isinstance(packet.get('to'), str):
                continue
            guest = room.guests.get(packet['to'])
            if guest is None:
                continue
            try:
                if packet.get('op') == 'close':
                    await guest.close()
                elif packet.get('op') == 'data' and isinstance(packet.get('data'), dict):
                    await guest.send(raw)
            except ConnectionClosed:
                continue
    finally:
        del rooms[code]
        await asyncio.gather(*(guest.close(1001, 'Host left') for guest in room.guests.values()))


async def join_room(socket, code):
    room = rooms.get(code)
    if room is None:
        await send(socket, op='error', reason='peer-unavailable')
        return
    guest_id = 'gti-guest-' + secrets.token_hex(10)
    room.guests[guest_id] = socket
    try:
        await send(room.host, op='joined', peer=guest_id)
        await send(socket, op='ready', peer=guest_id)
        async for raw in socket:
            packet = json.loads(raw)
            if isinstance(packet, dict) and packet.get('op') == 'data' and isinstance(packet.get('data'), dict):
                # Assign the sender here. Guests can only address their own host.
                await send(room.host, op='data', peer=guest_id, data=packet['data'])
    finally:
        del room.guests[guest_id]
        if rooms.get(code) is room:
            await send(room.host, op='left', peer=guest_id)


async def handle(socket):
    try:
        request = json.loads(await asyncio.wait_for(socket.recv(), timeout=10))
        if not isinstance(request, dict):
            return
        code = request.get('code')
        if not isinstance(code, str) or not re.fullmatch('[A-HJ-NP-Z2-9]{6}', code):
            await socket.close(1008, 'Invalid code')
            return
        if request.get('op') == 'host':
            await host_room(socket, code)
        elif request.get('op') == 'join':
            await join_room(socket, code)
    except ConnectionClosed:
        pass
    except (ValueError, RecursionError, asyncio.TimeoutError):
        await socket.close(1008, 'Invalid lobby message')


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bind', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    async with serve(handle, args.bind, args.port, compression=None, max_size=4*1024*1024):
        print(f'Co-op relay listening on {args.bind}:{args.port}', flush=True)
        await asyncio.Future()


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
