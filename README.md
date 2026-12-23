# CacheDoctor

CacheDoctor finds the lines of a small C program that cause cache misses, explains why they miss, suggests a fix, and
checks that fix by timing the program before and after.

A Computer Architecture and Organization (CAO) course project by Sarvesh Suhas Kute.

![Architecture diagram](docs/architecture.svg)

## Quick start

You need an Apple Silicon Mac with Xcode's command line tools, [Homebrew](https://brew.sh) and Node.js 24 or newer.

```bash
brew install llvm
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
| Sum by column → by row | Loop interchange | 778,271 → 75,626 | 51.2 → 13.2 ms | **3.87x faster** |
| Matrix multiply ijk → ikj, N=512 | Loop interchange | 931,414 → 29,185 | 92.8 → 45.5 ms | **2.04x faster** |
| Matrix multiply ijk → ikj, N=500 | Loop interchange | same simulation | 40.6 → 42.2 ms | **No clear difference** |
| Matrix multiply ikj → blocked | Blocking | 29,185 → 11,611 | 45.1 → 53.8 ms | **1.19x slower** |
| Transpose → blocked | Blocking | 979,989 → 190,816 | 78.8 → 37.1 ms | **2.13x faster** |
| 12 arrays → padded | Array padding | 67,550 → 1,524 | 61.8 → 40.8 ms | **1.51x faster** |

Fewer simulated misses did not always mean a faster program, which is why the verifier exists.
[docs/viva.md](docs/viva.md) explains the two surprising rows.

The matrix multiply rows were simulated with 96 × 96 matrices and an 8 KB cache, scaled down to match. The others used
this Mac's L1 size (128 KB). Your timings will differ a little on each run.

## Using it from the terminal

| Command | What it does |
|---|---|
| `npm run cache-info` | Shows this Mac's real cache sizes |
| `npm run trace -- program.c` | Lists each memory access with its source line |
| `npm run simulate -- program.c` | Simulates the cache: misses per line, miss types and advice |
| `npm run verify -- before.c after.c` | Checks the outputs match, then times both versions |
| `npm run demo -- transpose` | Runs one demo from start to finish (no name runs all of them) |
| `npm test` | Runs all the tests |

Useful options:

```bash
npm run simulate -- programs/stage3/three_misses.c --size 4K --block 128 --assoc 2 --policy fifo
```

```bash
npm run verify -- programs/demos/column_sum.c programs/demos/row_sum.c -D N=4000 --runs 20
```

- `--assoc` takes a number or `full`. `--policy` is `lru`, `fifo` or `random`.
- `-D N=4000` sets a size inside the C program, for programs that allow it with `#ifndef N`.

## How it works

1. **Tracer.** Homebrew's clang adds a function call before every load and store. A small C runtime
   ([runtime.c](tracer/runtime/runtime.c)) saves the address, size, read or write, and the code address (PC).
2. **Line mapping.** macOS loads programs at a random address (ASLR). [line-map.js](tracer/line-map.js) subtracts that
   shift, then looks up each PC in the debug information to get a file and line.
3. **Simulator.** [cache.cpp](simulator/src/cache.cpp) models a set-associative cache with LRU, FIFO or random
   replacement, write-back and write-allocate. An access that crosses a block boundary counts once for each block.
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

- **One simulated cache.** Real hardware also has an L2 cache and prefetching, which loads blocks before they are asked
  for. Simulated misses will not exactly match the real machine.
- **Some cache details are assumed.** macOS reports the size and block size, but not the associativity (assumed 8-way),
  replacement policy (LRU by default), hit time or miss penalty.
- **Some accesses are not traced:** whole-struct copies, library functions such as `printf`, values the compiler saves on
  the stack, and threads other than the main one.
- **Small inputs only.** Tracing stops after 5 million accesses, with a warning.
- **Conflict counts can change between runs** if cache size ÷ associativity is over 16 KB, because macOS moves the
  program in 16 KB steps.
- **With FIFO or random replacement,** "conflict" also includes misses caused by poor replacement choices.
- **The advisor cannot prove a fix is safe.** The verifier only shows that the outputs match for the input it ran.
- **Built without vectorization,** so the comparison is about memory order. A normal `-O2` build may give different
  speedups. Timings cover the whole program, including setup.

## How it is tested

`npm test` runs 34 tests. They include 53 small cache checks worked out by hand, with the working shown in
[cache_test.cpp](simulator/tests/cache_test.cpp), and a program whose compulsory, capacity and conflict misses were
predicted on paper first.

## Folders

| Folder | Contents |
|---|---|
| `tracer/` | Tracing runtime, build steps, line mapping |
| `simulator/` | C++ cache model, miss types, per-line report |
| `advisor/` | Access pattern detection and the fix rules |
| `verifier/` | Output check, timing and statistics |
| `dashboard/` | React page and Express API |
| `programs/` | Demo C programs |
| `scripts/` | Demo runner and Mac cache details |
| `tests/` | Automated tests |
| `docs/` | Diagram, recorded results, [viva questions](docs/viva.md), [demo script](docs/demo-script.md) |
