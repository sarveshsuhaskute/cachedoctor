# Demo script (about 7 minutes)

## Before you present

- Plug in the Mac and close heavy apps, so timings are steady.
- Run this in the project folder, and leave the terminal open:

```bash
npm run dashboard
```

- Open http://localhost:4100 and wait for the first example to load.
- Keep [results.txt](results.txt) and [architecture.svg](architecture.svg) open in other tabs.

## 1. The problem (45 seconds)

**Show:** the first example, *Adding up a matrix: by column, then by row*.

**Say:** "Both versions of this program add up the same matrix and print the same answer. One is more than three
times slower, and nothing in the code looks wrong. CacheDoctor finds out why."

## 2. How it works (45 seconds)

**Show:** the architecture diagram.

**Say:** "The compiler adds a call before every load and store. I record the accesses, replay them through a cache
simulator, and match every miss to its source line. The left side is simulated. The right side is real timing on this
Mac."

## 3. Find the slow line (1 minute)

**Do:** go back to the dashboard and hover over the dark cell on line 17.

**Say:** "Line 17 causes 95% of the misses. C stores a matrix row by row, but this loop goes down the columns. Every step
jumps 4400 bytes, so it loads a 128-byte block and uses only 4 bytes of it."

**Point at:** the advice, *try loop interchange*, and the AMAT box. "macOS doesn't report these load times or the
associativity, so I measured them."

## 4. Prove the fix (1 minute)

**Do:** scroll down to *Before and after: misses*, then press **Time both versions**.

**Say while it runs:** "Swapping the two loops removes 90% of the simulated misses. Now it runs both versions 10 times,
without tracing, taking turns. It first checks that they print the same answer."

**Point at:** the dots. "Each dot is one run, so you can see how much the timing varies."

## 5. The three types of miss (1 minute)

**Do:** choose *One loop for each miss type (no fix)*.

**Say:** "Each loop here causes one type. There are 67 compulsory, 64 capacity and 297 conflict misses, and I predicted
all of them on paper."

**Do:** change **Associativity** from 2-way to *Fully associative*.

**Say:** "The conflict misses are gone, but the 64 capacity misses stay. More ways can't help when the data doesn't fit."

## 6. When the fix does not work (1 minute)

**Do:** choose *Matrix multiplication: ijk, then ikj*. Press **Time both versions** at N=500, then press **Use N=512**
and time it again.

**Say:** "Same code and the same fix. At 500 it doesn't help, and can even be a few percent slower. At 512 it is about twice as fast. 512 is a
power of two, so a whole column lands in just 8 cache sets, and the blocks keep evicting each other."

## 7. When the simulator was wrong (1 minute)

**Do:** choose *Matrix multiplication: ikj, then blocked*. Point at the misses, then press **Time both versions**.

**Say:** "The simulator says blocking cuts misses by 60%, but the program gets slower. So was the simulator wrong?"

**Do:** set **Prefetching** to *Next block*.

**Say:** "I had left out prefetching. With it, blocking causes 15 times more misses, and the chip's own counters agree
that blocking is worse. The first model was too simple, and measuring showed me."

## 8. Limits (30 seconds)

**Say:** "The real chip is still smarter than my model. It has a better prefetcher and isn't true LRU, so the numbers won't match
exactly. The advisor knows three fixes, and it can't prove a fix is safe. That is why I always measure."

## If something goes wrong

| Problem | What to do |
|---|---|
| The page won't load | Check the terminal is still running `npm run dashboard` |
| "Port 4100 is in use" | Run `PORT=4200 npm run dashboard` and open http://localhost:4200 |
| Timings look noisy, or there is a CPU warning | Say so, close other apps and press the button again |
| Nothing works | Use `npm run demo -- traversal` in the terminal, or show `docs/results.txt` |
