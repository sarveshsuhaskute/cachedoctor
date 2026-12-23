#include "classifier.h"

bool FullyAssociativeLru::access(uint64_t block) {
    auto found = where_.find(block);
    if (found != where_.end()) {
        recent_.splice(recent_.begin(), recent_, found->second); // move to front
        return true;
    }
    if (where_.size() == capacity_) {
        where_.erase(recent_.back());
        recent_.pop_back();
    }
    recent_.push_front(block);
    where_[block] = recent_.begin();
    return false;
}

Outcome MissClassifier::classify(uint64_t block, bool hit) {
    bool first_use = seen_.insert(block).second;
    bool ideal_hit = ideal_.access(block);

    if (hit) return Outcome::Hit;
    if (first_use) return Outcome::Compulsory;
    return ideal_hit ? Outcome::Conflict : Outcome::Capacity;
}
