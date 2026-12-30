package com.grandline.entities;

/**
 * Navigator subclass (Nami) — Thunderbolt Tempo AoE stun.
 */
public class Navigator extends CrewMember {
    public Navigator(String id, String name, String unlockSeasonId, long bounty) {
        super(id, name, "Navigator", "Thunderbolt Tempo", 8.0, unlockSeasonId, bounty);
    }

    @Override
    public String triggerAssist() {
        return name + " summons THUNDERBOLT TEMPO!! (65 dmg + 2.5s stun)";
    }
}
