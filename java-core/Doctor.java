package com.grandline.entities;

/**
 * Doctor subclass (Tony Tony Chopper) — Cherry Heal restoring 35% HP.
 */
public class Doctor extends CrewMember {
    public Doctor(String id, String name, String unlockSeasonId, long bounty) {
        super(id, name, "Doctor", "Cherry Heal", 10.0, unlockSeasonId, bounty);
    }

    @Override
    public String triggerAssist() {
        return name + " casts CHERRY HEAL!! (+35% HP restored)";
    }
}
