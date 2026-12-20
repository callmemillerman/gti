# Co-op

Open index.html and choose **Co-op Online**. The same connection options appear in the pause menu. Everyone in a lobby must use the same connection type.

**PeerJS** is the default. Choose Create Lobby and share the six-character code. Friends enter the code and select Join.

## Python server on a trusted local network

One computer runs the relay. From the game folder, use Python 3.10 or later and run these commands.

```sh
python -m pip install "websockets>=14,<17"
python coop_server.py --bind 0.0.0.0
```

Choose **Python server** on each computer. Enter the relay computer's LAN address, for example `ws://192.168.1.25:8765`. The computer running the relay can use `ws://127.0.0.1:8765`. Allow TCP port 8765 on your private network if prompted. Use Create Lobby and Join as above.

The relay carries game messages. The player who creates the lobby runs the simulation and must stay connected. Keep the relay terminal open. Press Ctrl+C to stop all Python lobbies.

For two windows on one computer, run `python coop_server.py` to listen only on localhost. Use `--port` to choose a different port and update the address in the game.

For an HTTPS game page, use a `wss://` address with a TLS reverse proxy that forwards WebSockets to the relay. The included Python server uses plain WebSockets and lobby codes without user authentication.
