package com.grandline.entities;

import com.grandline.interfaces.Switchable;

/**
 * Swordsman subclass (Roronoa Zoro) — Three-Sword Style assist & tag-team fighter.
 */
public class Swordsman extends CrewMember implements Switchable {
    public Swordsman(String id, String name, String unlockSeasonId, long bounty) {
        super(id, name, "Swordsman", "Oni Giri", 3.0, unlockSeasonId, bounty);
    }

    @Override
    public void onTagIn() {
        System.out.println("  [Switchable.onTagIn()] " + name + " draws three swords!");
    }

    @Override
    public void onTagOut() {
        System.out.println("  [Switchable.onTagOut()] " + name + " shifts to AI_COMPANION mode.");
    }

    @Override
    public String useSkillOne() {
        return name + " dashes through with ONI GIRI!! (86 emerald slash dmg)";
    }

    @Override
    public String triggerAssist() {
        return name + " slashes with ONI GIRI!! (95 AoE dmg + heavy knockback)";
    }
}
