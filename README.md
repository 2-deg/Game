# MindIsles — Knowledge Beehive Kingdom

An original educational strategy game played on a living hexagonal beehive map.
Zero weapons, zero violence — every clash is a battle of knowledge.

- 37 hexagonal cells across Rings 0–3 with adjacency synergy bonuses
- Every cell grows Lv.1 → Lv.10, becoming a Golden Mastered Cell at Lv.10
- 24 playable expert roles (Student, Mathematician, Physicist, Chemical Engineer, Java Expert, AI/ML Engineer, and more)
- Free role selection: any role in any cell, but you must prove that role at that cell's level
- Exact 3-try rule: miss 1 = hint, miss 2 = stronger clue, miss 3 = full explanation + level restart
- Concept Cards, Knowledge Vault, achievements, sound, and localStorage saving
- Fully responsive for phone/touch and desktop/mouse + keyboard

## Play locally

Open `index.html` in any browser. No build step or server is required.

## Deploy on Render (free static site)

This game is a single static file — no backend, database, or env vars needed.

**Option A — Blueprint (uses `render.yaml` in this repo):**
1. Push/merge this repo to GitHub `main`.
2. In the [Render Dashboard](https://dashboard.render.com) click **New → Blueprint**.
3. Select this repository, confirm the `mindisles` static service, and apply.
4. Render publishes the repo root; your game is live at
   `https://mindisles-xxxx.onrender.com` (Render picks the exact subdomain).

**Option B — Manual Static Site:**
1. **New → Static Site**, connect this repo, branch `main`.
2. Build Command: leave blank (or `true`) — `index.html` is already built.
3. Publish Directory: `.`
4. Click **Create Static Site**.

