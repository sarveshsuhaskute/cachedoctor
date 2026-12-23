# CacheDoctor

**Finds the lines of C code that cause cache misses, explains why, suggests a fix, and times the fix to see if it works.**

![The CacheDoctor dashboard. Line 17 of a C program is highlighted as causing 95.1% of the cache misses, and the advice is to try loop interchange.](docs/dashboard.png)

Two C programs can do the same work and print the same answer, yet one runs almost four times slower, only because of the
order it visits memory. CacheDoctor shows which line is to blame.

- **Finds the line.** It records every load and store using LLVM, replays them through a simulated L1, L2 and TLB, and
  matches each miss to its source line and cause.
- **Tests the fix.** It checks that both versions print the same output, then times each at least 10 times. The best demo
  ran **3.8x faster**. When a fix makes a program slower, it says so.
- **Checked against real hardware.** Predictions were compared with an Apple M3 Pro's own miss counters. For walks down
  matrix columns, they agree **within about 5%**.
- **Measures what macOS doesn't report:** an 8-way L1 cache, a 160-page TLB, and the time each level takes.

**Built with** C, C++17, LLVM/clang, Node.js, Express and React, by [Sarvesh Suhas Kute](https://github.com/sarveshsuhaskute).

## Quick start

You need an Apple Silicon Mac with Xcode's command line tools, [Homebrew](https://brew.sh) and Node.js 24 or newer.

```bash
brew install llvm
git clone https://github.com/sarveshsuhaskute/cachedoctor.git
cd cachedoctor
npm install
npm run dashboard
```

Then open http://localhost:4100. Press Ctrl+C in the terminal to stop.

> The dashboard compiles and runs the C code you give it, with your normal permissions. Only run code you trust.

## Results

Two kinds of numbers appear in this project, and they are always labelled:

- **Simulated:** counted by the cache simulator, using a small input.
- **Measured:** real running time on the Mac, using a bigger input and no tracing.

These come from one run of `npm run stage4` on a MacBook with an M3 Pro. The full output is in
[docs/results.txt](docs/results.txt).

| Demo | Fix | Simulated misses | Measured time (median of 10) | Result |
|---|---|---|---|---|
| Sum by column → by row | Loop interchange | 778,271 → 75,626 | 55.1 → 14.4 ms | **3.82x faster** |
| Matrix multiply ijk → ikj, N=512 | Loop interchange | 931,414 → 29,185 | 83.0 → 44.7 ms | **1.86x faster** |
| Matrix multiply ijk → ikj, N=500 | Loop interchange | same simulation | 39.5 → 41.5 ms | **1.05x slower** |
| Matrix multiply ikj → blocked | Blocking | 29,185 → 11,611 | 44.9 → 53.2 ms | **1.19x slower** |
| Transpose → blocked | Blocking | 979,989 → 190,816 | 78.4 → 37.4 ms | **2.10x faster** |
| 12 arrays → padded | Array padding | 67,550 → 1,524 | 63.2 → 42.3 ms | **1.49x faster** |

The matrix multiply rows were simulated with 96 × 96 matrices and an 8 KB cache, scaled down to match. The others used
this Mac's L1 size (128 KB). Your timings will differ a little on each run.

## The most interesting result

Blocking is a textbook optimization, and the first simulator predicted it would cut matrix multiply's cache misses by 60%.
The real program got **1.19x slower**. So either the measurement or the model was wrong.

| L1 misses | Before | After blocking |
|---|---|---|
| Simulated, first model | 29,185 | 11,611 |
| Counted by the chip (bigger input) | 1.2 million | **9.3 million** |
| Simulated, with prefetching added | 481 | **7,292** |

It was the model. The original loop walks along whole rows, which the hardware prefetcher handles almost perfectly, and
small tiles keep interrupting it. Adding a simple prefetcher to the simulator made it predict the same thing.

## Checked against the real chip

`npm run counters` reads the chip's own miss counters. The full output is in [docs/hardware.txt](docs/hardware.txt)
and [docs/hardware-experiments.txt](docs/hardware-experiments.txt).

**Same program and same input (N=4000).** Reproduce the simulator's side with
`npm run simulate -- programs/demos/column_sum.c -D N=4000 --max 70000000`, which needs about 0.5 GB of disk space:

| | Simulator | Chip |
|---|---|---|
| Column sum, L1 load misses | 16.0 million | 15.3 million |
| Column sum, TLB misses | 15.6 million | 16.1 million |
| Simple transpose, TLB misses | 15.6 million | 16.1 million |
| Blocked transpose, TLB misses | 0.5 million | 1.4 million |

**Matrix multiply:** the simulator says every column read of `b` misses at N=512. There are 134 million of them, and the
chip counted 137 million load misses. At N=500 it counted only 7.8 million, because 512 is a power of two and makes whole
columns compete for the same few cache sets.

**Arrays competing for one set:** share of loads that miss.

| Arrays | Simulator, one load at a time | Simulator, overlapping loads | Chip |
|---|---|---|---|
| 10 | 100% | 34% | 32% |
| 12 (the padding demo) | 100% | 50% | 45% |
| 16 | 100% | 50% | 69% |
| 24 | 100% | 100% | 84% |

A real CPU doesn't wait for a miss. It carries on, and one fetch serves every load of that block that arrives meanwhile.
Adding that brought the predictions for 10 to 16 arrays much closer, but not to an exact match.

`npm run measure-cache` measures the details that macOS doesn't report: the L1 is 8-way, and the TLB remembers 160
pages. One load takes 4 cycles from L1, 20.4 from L2 and 468 from memory, and a TLB miss adds 5.6.

## Using it from the terminal

| Command | What it does |
|---|---|
| `npm run cache-info` | Shows this Mac's cache details |
| `npm run measure-cache` | Measures the L1 associativity, the TLB and the load times |
| `npm run counters -- program.c` | Counts real L1 misses with the chip's counters (needs the full Xcode app) |
| `npm run trace -- program.c` | Lists each memory access with its source line |
| `npm run simulate -- program.c` | Simulates the cache: misses per line, miss types and advice |
| `npm run verify -- before.c after.c` | Checks the outputs match, then times both versions |
| `npm run demo -- transpose` | Runs one demo from start to finish (no name runs all of them) |
| `npm test` | Runs all the tests |

Useful options:

```bash
npm run simulate -- programs/stage3/three_misses.c --size 4K --block 128 --assoc 2 --policy fifo --prefetch
```

```bash
npm run verify -- programs/demos/column_sum.c programs/demos/row_sum.c -D N=4000 --runs 20
```

- `--assoc` takes a number or `full`. `--policy` is `lru`, `fifo` or `random`.
- `--prefetch` adds a next-block prefetcher, and `--overlap` lets loads overlap. Both are off by default, to match the
  textbook. `--l2 none` removes the L2 cache.
- `-D N=4000` sets a size inside the C program, for programs that allow it with `#ifndef N`.

## How it works

![Architecture diagram](docs/architecture.svg)

1. **Tracer.** Homebrew's clang adds a function call before every load and store. A small C runtime
   ([runtime.c](tracer/runtime/runtime.c)) saves the address, size, read or write, and the code address (PC).
2. **Line mapping.** macOS loads programs at a random address (ASLR). [line-map.js](tracer/line-map.js) subtracts that
   shift, then looks up each PC in the debug information to get a file and line.
3. **Simulator.** [cache.cpp](simulator/src/cache.cpp) models a set-associative cache with LRU, FIFO or random
   replacement, write-back and write-allocate. An access that crosses a block boundary counts once for each block.
   [lower_levels.cpp](simulator/src/lower_levels.cpp) adds an L2 cache and an optional prefetcher,
   and [tlb.h](simulator/src/tlb.h) adds a TLB.
4. **Miss types.** [classifier.cpp](simulator/src/classifier.cpp) runs an ideal cache alongside: same size, LRU, and any
   block can go anywhere.
   - **Compulsory:** the first ever use of the block.
   - **Capacity:** the ideal cache misses too.
   - **Conflict:** the ideal cache would have hit.
5. **Advisor.** [advisor.js](advisor/advisor.js) looks at how far each instruction jumps through memory. It suggests loop
   interchange, blocking or array padding only when the pattern matches. Otherwise it says "no confident suggestion".
6. **Verifier.** [verify.js](verifier/verify.js) builds both versions without tracing and rejects the fix if the outputs
   differ. It then takes turns running each version at least 10 times. A change only counts if the medians differ by at
   least 5% and the middle halves of the runs don't overlap.
7. **Dashboard.** A React page and an Express API that only accepts requests from this Mac.

## Limits

- **A simplified chip.** The real prefetcher is smarter. The overlap model assumes about one load per cycle, when the real
  rate changes from program to program. The TLB model has one level, and real TLBs have more.
- **Not true LRU.** Forced to do one load at a time, the chip missed 82% of the time where LRU would miss 100%. I could
  not identify its exact replacement policy, so the simulator still uses LRU.
- **Writes to new memory:** the chip counts almost every first write to fresh memory as a miss. The simulator does not.
- **The L2's associativity is assumed** (16-way).
- **Some accesses are not traced:** whole-struct copies, library functions such as `printf`, values the compiler saves on
  the stack, and threads other than the main one.
- **Small inputs only.** Tracing stops after 5 million accesses, with a warning.
- **Conflict counts can change between runs** if cache size ÷ associativity is over 16 KB, because macOS moves the
  program in 16 KB steps.
- **With FIFO or random replacement,** "conflict" also includes misses caused by poor replacement choices.
- **The advisor knows only three fixes,** and suggests them without writing the new code. It cannot prove a fix is safe:
  the verifier only shows that the outputs match for the input it ran.
- **Built without vectorization,** so the comparison is about memory order. A normal `-O2` build may give different
  speedups. Timings cover the whole program, including setup.

## How it is tested

`npm test` runs 62 tests, including:

- **69 small cache checks worked out by hand,** with the working shown in
  [cache_test.cpp](simulator/tests/cache_test.cpp).
- **A program whose misses of each type were predicted on paper first.**
- **18 programs the advisor had never seen,** written after its rules. On the first 10 it got 8 right, and I fixed the
  causes of the other 2. On the next 8 it got 6 right by my answers. For the other 2, my answers were wrong.

## Similar tools

Valgrind's Cachegrind also reports simulated cache misses for each source line. CacheDoctor's differences are that it
says which type each miss is, suggests a fix, times that fix, and checks its predictions against the real chip.
Cachegrind handles much larger programs.

## Folders

| Folder | Contents |
|---|---|
| `tracer/` | Tracing runtime, build steps, line mapping |
| `simulator/` | C++ cache model, miss types, per-line report |
| `advisor/` | Access pattern detection and the fix rules |
| `verifier/` | Output check, timing and statistics |
| `dashboard/` | React page and Express API |
| `programs/` | Demo C programs, and the experiments behind the overlap model |
| `measure/` | Measured cache details and hardware counters |
| `scripts/` | Demo runner |
| `tests/` | Automated tests |
| `docs/` | Diagram, recorded results, and [questions and answers](docs/viva.md) about how it all works |

## Licence

[MIT](LICENSE)
