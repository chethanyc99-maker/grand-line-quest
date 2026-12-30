package com.grandline.crew;

import com.grandline.interfaces.Switchable;
import java.util.ArrayList;
import java.util.List;

/**
 * Bounded generic PartySwitchManager<T extends Switchable> demonstrating
 * runtime polymorphism (activeFighter.useSkillOne() dispatches dynamically to
 * Luffy, Zoro, or Sanji).
 */
public class PartySwitchManager<T extends Switchable> {
    private final List<T> party = new ArrayList<>();
    private int activeIndex = 0;

    public void addFighter(T fighter) {
        if (fighter != null && party.size() < 3 && !party.contains(fighter)) {
            party.add(fighter);
        }
    }

    public T getActiveFighter() {
        return party.isEmpty() ? null : party.get(activeIndex);
    }

    public T switchTo(int slotIndex) {
        if (slotIndex < 0 || slotIndex >= party.size()) return getActiveFighter();
        if (slotIndex == activeIndex) return getActiveFighter();
        T prev = party.get(activeIndex);
        prev.onTagOut();
        activeIndex = slotIndex;
        T next = party.get(activeIndex);
        System.out.println("PartySwitchManager -> activeFighter = " + next.getClass().getSimpleName() + " [Switchable.onTagIn()]");
        next.onTagIn();
        return next;
    }

    public String invokeActiveSkillOne() {
        T cur = getActiveFighter();
        return cur != null ? cur.useSkillOne() : "No active fighter";
    }
}
