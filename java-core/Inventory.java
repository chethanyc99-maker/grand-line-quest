package com.grandline.collections;

import com.grandline.interfaces.Unlockable;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Generic bounded Inventory collection storing Unlockable artifacts such as RoadPoneglyphs.
 */
public class Inventory<T extends Unlockable> {
    private final int capacity;
    private final List<T> items;

    public Inventory(int capacity) {
        this.capacity = capacity;
        this.items = new ArrayList<>();
    }

    public synchronized boolean add(T item) {
        if (items.size() >= capacity) {
            return false;
        }
        for (T existing : items) {
            if (existing.getId().equals(item.getId())) {
                return false;
            }
        }
        items.add(item);
        return true;
    }

    public synchronized int count() {
        return items.size();
    }

    public synchronized boolean isFull() {
        return items.size() >= capacity;
    }

    public synchronized List<T> getAll() {
        return Collections.unmodifiableList(new ArrayList<>(items));
    }
}
