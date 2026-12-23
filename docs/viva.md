# Viva questions and answers

Numbers marked *simulated* come from the cache simulator. Numbers marked *measured* are real times from
[results.txt](results.txt). Say which is which when you quote them.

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

**3. Why simulate at all? Why not read the CPU's own miss counters?**
On macOS, reading those counters needs special privileges, and they give totals rather than a reason for each miss. A
simulator can say which line missed and whether it was compulsory, capacity or conflict. It also lets me change the
cache and see what happens.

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
Average memory access time = hit time + miss rate × miss penalty. Assume a 4-cycle hit and a 100-cycle penalty:
- Column order, 32.16% misses: 4 + 32.16 = **36.16 cycles**.
- Row order, 3.125% misses: 4 + 3.125 = **7.13 cycles**.

The miss rates are simulated. The 4 and 100 are assumptions, because macOS does not report them.

## Miss types

**12. What are the three types of miss?**
- **Compulsory:** the first ever use of the block.
- **Capacity:** the program uses more data than the cache holds.
- **Conflict:** the data would fit, but too many blocks share one set.

**13. How do you tell capacity and conflict apart?**
I run a second, ideal cache next to the real one: same size, fully associative, LRU. If a block misses in both, it is
capacity. If the ideal cache would have hit, it is conflict.

**14. Does more associativity fix every miss?**
No, only conflict misses. In `three_misses.c` with a 4 KB cache, going from 2-way to fully associative removes all 297
conflict misses, but the 64 capacity misses stay (*simulated*).

**15. How do you reduce each type?**

| Type | Ways to reduce it |
|---|---|
| Compulsory | Bigger blocks, prefetching |
| Capacity | Bigger cache, blocking, loop interchange |
| Conflict | More ways, array padding |

## The fixes

**16. Why is going down a column slow in C?**
C stores a matrix row by row. Moving down a column jumps a whole row each step, so it loads a 128-byte block, uses 4
bytes, and moves on. Going along the row uses all 32 integers in the block.

**17. Predict the misses for the row-order sum by hand.**
The matrix is 1100 × 1100 × 4 bytes = 4,840,000 bytes. Divided by 128 that is 37,812.5, so 37,813 blocks and 37,813
misses. The simulator reports exactly that.

**18. Why does transpose need blocking instead of interchange?**
One matrix is walked by row and the other by column. Swapping the loops only swaps which one suffers. Working on small
tiles lets both tiles stay in the cache until they are finished.

**19. How does array padding help?**
In `particles.c`, 12 arrays are each exactly 16 KB. One way of the cache is also 16 KB (128 sets × 128 bytes), so
element `i` of every array maps to the same set, which holds only 8 blocks. Adding one unused block to each array moves
each one to a different set.

The 128 sets assume an 8-way L1, because macOS does not report the associativity. The measured 1.51x speedup fits that.

**20. Why did interchange double the speed of matrix multiply at N=512, but do nothing at N=500?** *(measured)*
512 is a power of two. Each step down a column is 2048 bytes, or 16 blocks, so with 128 sets a column reaches only
8 sets. Those hold 8 × 8 = 64 blocks, but the column needs 512. At N=500 the steps don't line up, so the blocks spread
out.

I tested this by simulating a column-order sum with this Mac's L1 size. At N=500, 3.3% of the column reads missed. At
N=512, 100% missed, and 97% of those were conflicts.

This also assumes an 8-way L1. The measured times fit the explanation, but do not prove the exact associativity.

**21. Why did blocking make matrix multiply slower, with fewer simulated misses?** *(measured)*
The likely reason is that at N=512 the matrix is 1 MB, which already fits in the 16 MB L2 cache, and rows are easy to
prefetch. Little was left to gain, and the extra loops cost time. I have not proved this by measuring the hardware.

## Method and accuracy

**22. How accurate is the simulator?**
It is exact for the cache it models, and I checked it against sequences worked out by hand. It does not match the real
chip exactly, because that also has an L2 cache, prefetching and a replacement policy that macOS doesn't report.

**23. Why compile with `-O1`, without vectorization?**
At `-O0`, loop counters live in memory and flood the trace. Higher levels combine several elements into one access. `-O1`
without vectorization keeps one access per element, which is easier to match to the source.

**24. What is ASLR, and why does it matter here?**
macOS loads a program at a different random address each run, for security. Debug information uses the original
addresses, so I subtract the shift before looking up a line.

**25. How do you know a speedup is real and not noise?**
- Each version runs at least 10 times, and the two take turns, so a slow moment affects both.
- I use the median, which ignores odd slow runs.
- A change counts only if the medians differ by at least 5% and the middle halves of the runs don't overlap.

**26. Can the advisor break a program?**
It only makes suggestions, and it can't prove a change is safe. The verifier rejects a fix if the output differs, but
that only covers the input it ran.

**27. The dashboard runs C code. Is that safe?**
It listens only on this Mac, refuses requests from other websites, and stops programs after 10 seconds. It is not a
sandbox, so it should only run code you trust.

**28. What would you improve with more time?**
- Add a simulated L2 cache and a simple prefetcher.
- Trace whole-struct copies and library calls.
- Support programs with more than one thread.
