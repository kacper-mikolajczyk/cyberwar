# Model

All numbers are game assumptions chosen for balance. They are not measurements, so results describe this model and not real networks. Every number lives in `src/engine/config.ts`.

## Turn

1. Red spends up to 3 action points.
2. Each Red action makes noise on a node.
3. Monitoring turns some noise into alerts and adds false alarms.
4. Blue spends up to 3 budget points.
5. Offline nodes cost the company points, restores move on, the end is checked.

## Formulas

| What | Formula |
| --- | --- |
| Attack chance | vulnerability × Red skill × (1 − hardening) |
| Detection chance | action noise × monitoring coverage of the node |
| Business loss per turn | sum of the value of every isolated or restoring node |
| Patch | vulnerability × 0.7, at most 2 patches per node |
| Alert priority (Blue AI) | node value × alert confidence |
| Red AI utility | expected gain − cost weight × cost − risk weight × noise |

Chances are cut to the range 0 to 1. Recon (0.9), stealing passwords (0.6) and moving data out (0.8) use a fixed chance.

## Links between zones

A link that is not listed is blocked. Phishing does not need a link, because it arrives by e-mail.

| From | Without segmentation | With segmentation |
| --- | --- | --- |
| Internet | DMZ | DMZ |
| DMZ | DMZ, office, all servers | DMZ, file server |
| Office | office, all servers | office, file server, domain controller |
| File server | office, all servers | database, domain controller |
| Domain controller | office, all servers | office, file server, backup |
| Database, backup | office, all servers | nothing |

An isolated or restoring node has no links at all.

## What each side knows

- **Red** knows only nodes found by recon or taken by phishing. It does not know real vulnerabilities: its AI uses one guess (0.3).
- **Blue** knows its own actions, alerts and results of its investigations. `blueView()` removes access levels, vulnerabilities, Red log entries and the flag that says if an alert is real.
- An investigation gives the true answer with chance 0.7. Otherwise the result is "inconclusive".

- A false alarm always names an action that is possible for its node, so it does not give itself away.

## Rules worth knowing

- Red needs stolen passwords to enter a server from inside. A password reset removes passwords stolen in one zone.
- A restore takes 4 turns. If the backup server is taken or offline when it ends, the restore fails and the node stays isolated.
- Red wins with 30 GB of data, or when business loss reaches 280.
- Blue wins at turn 72, or when Red has held at least one node before and then holds none for 5 turns.

## Randomness

`Rng` is a seeded generator (mulberry32). Red, Red AI, monitoring and Blue each have their own stream made from the same seed. An extra roll for one of them does not shift the others.
