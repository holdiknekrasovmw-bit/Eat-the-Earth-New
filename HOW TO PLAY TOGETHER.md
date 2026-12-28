# Eat the Earth together

## On Patch

1. **Host** — Choose **Co-op → Host a game**. Click the room code to copy the invite link.
2. **Friends** — Open the link and choose **Join**, or enter the code under **Co-op**.

Up to 4 players, from anywhere. Each person needs their own Patch account or browser. Only the host’s game is saved, and the room closes when the host leaves or reloads.

## On your own Wi-Fi

**2–4 players on the same trusted Wi-Fi.** Only the host needs this folder and a Node.js runtime. Friends join in their browsers.

1. **Host** — Unzip the whole folder. On Mac, double-click **Start Co-op.command**. On Windows, double-click **Start Co-op.cmd**. Leave the terminal window open.
2. In the game, choose **Co-op → Host a game**. Click the room code to copy the invite link and send it to your friends.
3. **Friends** — Open the link and choose **Join**. If the link fails, open the network address in the host’s terminal, select **Co-op** and enter the six-character code.

Only the host’s game is saved. To continue, use the same launcher and browser profile at [the host address](http://127.0.0.1:4173/). Opening the HTML file directly uses a separate save.

If the room drops, the host can open a new one in the same browser profile and share a fresh invite. Play resumes at the last bite the host saved. A scoop still on its way to your mouth doesn’t count.

To finish, choose **Close room** in Controls, then press **Control+C** in the terminal. Start a new room and send a fresh invite when you return.

If the browser stays closed, open [the host address](http://127.0.0.1:4173/) while the launcher is running. You can also start the game from this folder with `node server.cjs --lan --open`.
