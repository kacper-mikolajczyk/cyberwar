# CYBERWAR

A short turn-based game. An intruder moves through a small company towards its database. You see only alarms, and some of them are false. Check, cut off or repair the right places for 20 turns. There are four intruders to beat, each with its own style and three levels, and the pace rises during the game.

You can also play the other side (Red Team): break in, use false alarms to keep the defender busy, and steal four parts of the data in 15 turns. There are three defenders.

Everything is fictional. Attack actions only change numbers in the game model. There are no real commands, exploits or network connections.

## Run

Node.js 22.12 or newer is needed.

```bash
npm install
npm run dev
```

Open the address that appears in the terminal.

The project also has a larger simulation where a computer attacker plays against a computer defender. Add `#symulacja` to the address and reload, or use the terminal.

| Other commands | What they do |
| --- | --- |
| `npm run sim -- --seed 42 --why` | one game, with an explanation of every score |
| `npm run sim -- --seed 42 --soc` | the same game as Blue sees it |
| `npm run sim -- --runs 500` | 500 games and the win rate |
| `npm test` | tests |

## How it works

The rules of the game are in `src/game/` and do not know about React. The map, the hints and the buttons use only what the player can know, and a test checks this. After each game a replay shows what the intruder really did.

The larger simulation is in `src/engine/`. Its formulas and assumptions are in [docs/MODEL.md](docs/MODEL.md).

Results describe the assumptions of this model, not how well security controls work in real networks.

Most of the code was written with AI tools.
