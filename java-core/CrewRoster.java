package com.grandline.crew;

import com.grandline.entities.Pirate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Bounded generic CrewRoster<T extends Pirate> mirroring CrewManager.js.
 */
public class CrewRoster<T extends Pirate> {
    private final List<T> recruited = new ArrayList<>();
    private final List<T> activeParty = new ArrayList<>();
    private static final int MAX_ACTIVE = 2;

    public void recruit(T member) {
        if (member != null && !recruited.contains(member)) {
            recruited.add(member);
        }
    }

    public boolean equip(T member) {
        if (!recruited.contains(member)) return false;
        if (activeParty.contains(member)) return true;
        if (activeParty.size() >= MAX_ACTIVE) activeParty.remove(0);
        activeParty.add(member);
        return true;
    }

    public int count() { return recruited.size(); }
    public List<T> getRecruited() { return Collections.unmodifiableList(recruited); }
    public List<T> getActiveParty() { return Collections.unmodifiableList(activeParty); }
}
