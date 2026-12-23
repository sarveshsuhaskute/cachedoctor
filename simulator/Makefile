OUT := ../build/simulator
CXXFLAGS := -std=c++17 -Wall -Wextra -Wpedantic
MODEL := src/cache.cpp src/classifier.cpp src/lower_levels.cpp
HEADERS := src/cache.h src/classifier.h src/lower_levels.h src/tlb.h ../tracer/runtime/trace_format.h

all: $(OUT)/cachesim $(OUT)/cache_test

$(OUT)/cachesim: src/main.cpp $(MODEL) $(HEADERS) Makefile | $(OUT)
	c++ $(CXXFLAGS) -O2 src/main.cpp $(MODEL) -o $@

# The sanitizers make the tests fail on memory errors and undefined behaviour.
$(OUT)/cache_test: tests/cache_test.cpp $(MODEL) $(HEADERS) Makefile | $(OUT)
	c++ $(CXXFLAGS) -g -fsanitize=address,undefined tests/cache_test.cpp $(MODEL) -o $@

$(OUT):
	mkdir -p $@

.PHONY: all
