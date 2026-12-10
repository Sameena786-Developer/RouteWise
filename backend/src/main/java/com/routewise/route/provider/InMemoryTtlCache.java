package com.routewise.route.provider;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lightweight bounded in-memory TTL cache for repeated geocoding and routing requests.
 */
public class InMemoryTtlCache<V> {

    private record CacheEntry<V>(V value, Instant expiresAt) {
        boolean isExpired(Instant now) {
            return now.isAfter(expiresAt);
        }
    }

    private final ConcurrentHashMap<String, CacheEntry<V>> store = new ConcurrentHashMap<>();
    private final int maxEntries;
    private final long defaultTtlSeconds;

    public InMemoryTtlCache(int maxEntries, long defaultTtlSeconds) {
        this.maxEntries = Math.max(32, maxEntries);
        this.defaultTtlSeconds = Math.max(30, defaultTtlSeconds);
    }

    public Optional<V> get(String key) {
        CacheEntry<V> entry = store.get(key);
        if (entry == null) {
            return Optional.empty();
        }
        if (entry.isExpired(Instant.now())) {
            store.remove(key, entry);
            return Optional.empty();
        }
        return Optional.of(entry.value());
    }

    public void put(String key, V value) {
        if (value == null) {
            return;
        }
        if (store.size() >= maxEntries) {
            evictExpiredOrOldest();
        }
        store.put(key, new CacheEntry<>(value, Instant.now().plusSeconds(defaultTtlSeconds)));
    }

    private void evictExpiredOrOldest() {
        Instant now = Instant.now();
        for (Map.Entry<String, CacheEntry<V>> e : store.entrySet()) {
            if (e.getValue().isExpired(now)) {
                store.remove(e.getKey(), e.getValue());
            }
        }
        if (store.size() >= maxEntries) {
            int toRemove = Math.max(1, maxEntries / 4);
            for (String key : store.keySet()) {
                store.remove(key);
                if (--toRemove <= 0) {
                    break;
                }
            }
        }
    }
}
