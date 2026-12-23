# Viva questions and answers

Numbers marked *simulated* come from the cache simulator. Numbers marked *measured* are real: times from
[results.txt](results.txt), and miss counts from the chip's own counters in [hardware.txt](hardware.txt). Say which is
which when you quote them.

## The project

**1. What does CacheDoctor do?**
It takes a small C program, finds the lines causing cache misses, says why they miss, suggests a fix, and then times
the program before and after to see whether the fix really helped.

**2. Walk me through how it works.**
1. The compiler adds a call before every load and store, and a small runtime records each access.
2. Each recorded code address is turned into a file and line.
3. A simulator replays the accesses and labels each miss.
4. An advisor matches the access pattern to a known fix.
5. A verifier checks that the output is unchanged and times both versions.

**3. The chip can count its own misses. Why simulate at all?**
The hardware counters give a total. They don't say whether a miss was compulsory, capacity or conflict, and they can't
show what a different cache would do. The simulator does both. I use the real counters to check the simulator.

**4. What was the hardest part?**
Getting a trace that is complete. Two problems failed silently:
- The compiler ignored the tracing flags until I also added `func`.
- It turned simple loops into `memset` and `memcpy` calls, which hid their accesses. `-fno-builtin` stopped that.

## Cache basics

**5. What are temporal and spatial locality?**
- **Temporal:** data used now is likely to be used again soon.
- **Spatial:** data near it is likely to be used soon. That is why a cache loads a whole block, not one value.

**6. How is an address split up to find a block?**
Into tag, set index and offset. For a 128 KB, 8-way cache with 128-byte blocks:
- Blocks = 128 KB ÷ 128 = 1024. Sets = 1024 ÷ 8 = 128.
- Offset = 7 bits (2⁷ = 128 bytes). Index = 7 bits (2⁷ = 128 sets). The rest is the tag.

**7. Direct mapped, set associative, fully associative: what is the difference?**
How many places a block can go: one, a few (the ways of its set), or anywhere. More ways mean fewer conflict misses, but
the hardware must compare more tags at once, which costs time, area and power.

**8. What do write-back and write-allocate mean?**
- **Write-back:** a write changes only the cache and marks the block dirty. Memory is updated when the block is evicted.
- **Write-allocate:** a write that misses loads the block into the cache first.

**9. Compare LRU, FIFO and random replacement.**
- **LRU** evicts the block unused for longest. It suits temporal locality but needs the most bookkeeping.
- **FIFO** evicts the block loaded first, even if it was just used.
- **Random** is the simplest, and never has a predictable worst case.

**10. Can a bigger cache miss more?**
With FIFO, yes. This is Belady's anomaly. For the blocks 1 2 3 4 1 2 5 1 2 3 4 5, FIFO misses 9 times with 3 places
and 10 times with 4. My simulator tests check this example. It never happens with fully associative LRU.

**11. What is AMAT? Work one out.**
Average memory access time = hit time + miss rate × miss penalty. The penalty is the extra time a miss takes. I also add
the cost of TLB misses.

For the column-order sum, 32.16% of accesses miss L1. All of those wait for L2, and 4.86% of them go on to memory.
13.47% of accesses miss the TLB. With the times measured on this Mac:
- Penalty = (20.4 − 4) + 4.86% × (468 − 20.4) = 38.1 cycles.
- AMAT = 4 + 32.16% × 38.1 + 13.47% × 5.6 = **17.02 cycles**.

The miss rates are simulated. The times are measured.

**12. How did you measure the associativity, when macOS doesn't report it?**
With a pointer chase: each load gives the address of the next one, so loads can't overlap.
- I space blocks 16 KB apart, so they all map to the same set.
- With up to 8 blocks, each load takes 4 cycles. With 9, the time jumps. So the set holds 8 blocks: **8-way**.
- Spacing them 32 KB or 64 KB apart also gives 8. At 8 KB apart about twice as many fit, because they use two sets.

Run it with `npm run measure-cache`.

**13. What do the L2 cache, the prefetcher and the TLB do?**
- **L2** is bigger and slower than L1. It catches most L1 misses before they reach memory.
- **A prefetcher** loads blocks before the program asks for them. Mine is simple: when a block is used, it fetches the
  next one too. That removes almost all misses when walking in order, but doesn't help column walks.
- **The TLB** remembers where recently used pages are in memory. Programs use virtual addresses, so every access needs
  this. I measured 160 entries, by visiting one block on each of many pages: the 161st made loads slower.

## Miss types

**14. What are the three types of miss?**
- **Compulsory:** the first ever use of the block.
- **Capacity:** the program uses more data than the cache holds.
- **Conflict:** the data would fit, but too many blocks share one set.

**15. How do you tell capacity and conflict apart?**
I run a second, ideal cache next to the real one: same size, fully associative, LRU. If a block misses in both, it is
capacity. If the ideal cache would have hit, it is conflict.

**16. Does more associativity fix every miss?**
No, only conflict misses. In `three_misses.c` with a 4 KB cache, going from 2-way to fully associative removes all 297
conflict misses, but the 64 capacity misses stay (*simulated*).

**17. How do you reduce each type?**

| Type | Ways to reduce it |
|---|---|
| Compulsory | Bigger blocks, prefetching |
| Capacity | Bigger cache, blocking, loop interchange |
| Conflict | More ways, array padding |

## The fixes

**18. Why is going down a column slow in C?**
C stores a matrix row by row. Moving down a column jumps a whole row each step, so it loads a 128-byte block, uses 4
bytes, and moves on. Going along the row uses all 32 integers in the block.

**19. Predict the misses for the row-order sum by hand.**
The matrix is 1100 × 1100 × 4 bytes = 4,840,000 bytes. Divided by 128 that is 37,812.5, so 37,813 blocks and 37,813
misses. The simulator reports exactly that.

**20. Why does transpose need blocking instead of interchange?**
One matrix is walked by row and the other by column. Swapping the loops only swaps which one suffers. Working on small
tiles lets both tiles stay in the cache until they are finished.

**21. How does array padding help?**
In `particles.c`, 12 arrays are each exactly 16 KB. One way of the cache is also 16 KB (128 sets × 128 bytes), so
element `i` of every array maps to the same set, which holds only 8 blocks. Adding one unused block to each array moves
each one to a different set.

**22. Why did interchange double the speed of matrix multiply at N=512, but not help at N=500?** *(measured)*
512 is a power of two. Each step down a column is 2048 bytes, or 16 blocks, so with 128 sets a column reaches only
8 sets. Those hold 8 × 8 = 64 blocks, but the column needs 512. At N=500 the steps don't line up, so the blocks spread
out.

At N=500 it is even about 5% slower, right at the limit of what I count as a real change.

The chip's counters confirm the explanation. At N=512 the program reads down columns 512³ = 134 million times, and the hardware
counted 137 million load misses: practically every one. At N=500 it counted only 7.8 million.

**23. Why did blocking make matrix multiply slower, when the simulator predicted fewer misses?** *(measured)*
Because the first prediction left out prefetching. The ikj order walks along whole rows, which a prefetcher handles
almost perfectly. Small tiles keep interrupting those walks.

- *Simulated* misses without prefetching: 29,185 → 11,611. Blocking looks better.
- *Simulated* misses with prefetching: 481 → 7,292. Blocking looks much worse.
- *Measured* on the chip: 1.2 million → 9.3 million load misses. It really is worse.

This is my favourite result: the model was too simple, the measurement showed it, and a better model explained it.

**24. The padding demo first predicted 100% misses, but the chip counted 45%. Why?** *(measured)*
Two differences, which I separated with an experiment. I rewrote the demo so each load must finish before the next
starts, and counted again.
- **100% → 82%: the chip isn't true LRU.** Even one load at a time, some blocks survive.
- **82% → 45%: loads overlap.** Normally the CPU carries on during a miss. One fetch then serves several loads of
  the same block.

I added overlapping loads to the simulator: a fetch lasts about 20 lookups, the same as the measured L2 time in
cycles. I fixed its predictions for 10, 16 and 24 arrays before measuring them:

| Arrays | Predicted | Chip |
|---|---|---|
| 10 | 34% | 32% |
| 16 | 50% | 69% |
| 24 | 100% | 84% |

Without overlap it predicts 100% for all of them. So it is much better for 10 and 16 arrays, no better for 24, and
still only a simple model.

**25. Why did blocking speed up transpose so much?** *(measured)*
Two reasons. It cuts L1 misses, as the simulator first showed. It also cuts TLB misses: going down a column of a
4000 × 4000 matrix touches a new page almost every step, and that is nearly 4000 pages for a TLB of 160.
- *Simulated:* 15.6 million TLB misses → 0.5 million.
- *Measured:* 16.1 million → 1.4 million.

I have not measured how much of the speedup comes from each.

## Method and accuracy

**26. How accurate is the simulator?**
It is exact for the cache it models. I checked it against 69 sequences worked out by hand and against separately written
versions. Against the real chip, on the same input, column-walk load misses and TLB misses agreed to within about 5%. It
is less accurate when many blocks compete for one set, and it does not model everything a real prefetcher does.

**27. Why compile with `-O1`, without vectorization?**
At `-O0`, loop counters live in memory and flood the trace. Higher levels combine several elements into one access. `-O1`
without vectorization keeps one access per element, which is easier to match to the source.

**28. What is ASLR, and why does it matter here?**
macOS loads a program at a different random address each run, for security. Debug information uses the original
addresses, so I subtract the shift before looking up a line.

**29. How do you know a speedup is real and not noise?**
- Each version runs at least 10 times, and the two take turns, so a slow moment affects both.
- I use the median, which ignores odd slow runs.
- A change counts only if the medians differ by at least 5% and the middle halves of the runs don't overlap.

**30. How good is the advisor?**
I tested it on programs written after its rules, with the answers decided first.
- **First 10 programs:** 8 right. One mistake was serious: it suggested blocking for a heat simulation, where that would
  give wrong answers. I fixed the cause, not just that case.
- **Next 8 programs:** 6 matched my answers straight away. For the other 2, my answers were wrong: the arrays fit in the
  cache, so there was nothing to fix.

It knows only three fixes, and it can't prove a change is safe. The verifier rejects a fix if the output differs, but
that only covers the input it ran.

**31. The dashboard runs C code. Is that safe?**
It listens only on this Mac, refuses requests from other websites, and stops programs after 10 seconds. It is not a
sandbox, so it should only run code you trust.

**32. What would you improve with more time?**
- Work out the chip's real replacement policy, and simulate a smarter prefetcher.
- Write the fixed version automatically, instead of only suggesting it.
- Trace whole-struct copies and library calls.
- Support programs with more than one thread.
