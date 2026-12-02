# Five Crowns Online

A classic-style, three-player real-time Five Crowns web app. It uses Node.js, Express, and Socket.IO. The server owns each room's deck, hands, turn, and scores; each browser receives only its own private hand.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000` in three browser windows/devices. Create a room in one and join using its six-character code in the other two.

## Publish a public link (Render)

1. Create a GitHub repository and upload the contents of this folder.
2. In Render, choose **New → Web Service**, connect that repository, and select the Node runtime.
3. Set **Build Command** to `npm install` and **Start Command** to `npm start`.
4. Deploy. Render will provide a public `https://...onrender.com` URL to share with friends.

The app uses in-memory rooms. A room remains available while the server process is running; restarting/redeploying the service ends active games. For a small private game night this is fine. A production version should use persistent storage and reconnect support.

## Game notes

- Three players, eleven rounds, starting at three cards and increasing to thirteen.
- Five suits: stars, hearts, clubs, spades, and diamonds; two packs with three Jokers per pack.
- The rank matching the round is wild, and Jokers are always wild.
- Players draw from the deck or discard pile, then discard one card.
- Books (same rank) and runs (consecutive ranks in one suit) can be laid down. Wild cards can fill gaps.
- Remaining hand points: 3–10 face value, J=11, Q=12, K=13, round wilds=20, Jokers=50.
- Lowest total score after round eleven wins.

This is an independent fan-made implementation and is not affiliated with or endorsed by the publisher of Five Crowns. Card game names and trademarks belong to their respective owners.
