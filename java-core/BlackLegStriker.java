package com.grandline.entities;

import com.grandline.interfaces.Switchable;

/**
 * Black Leg Striker subclass (Vinsmoke Sanji) implementing Switchable tag-team combat.
 */
public class BlackLegStriker extends CrewMember implements Switchable {
    public BlackLegStriker(String id, String name, String unlockSeasonId, long bounty) {
        super(id, name, "Cook", "Diable Jambe: Concasse", 3.0, unlockSeasonId, bounty);
    }

    @Override
    public void onTagIn() {
        System.out.println("  [Switchable.onTagIn()] " + name + " dashes in with flaming kicks!");
    }

    @Override
    public void onTagOut() {
        System.out.println("  [Switchable.onTagOut()] " + name + " shifts to AI_COMPANION mode.");
    }

    @Override
    public String useSkillOne() {
        return name + " unleashes DIABLE JAMBE: CONCASSE!! (78 fire dmg + shockwave)";
    }

    @Override
    public String triggerAssist() {
        return name + " strikes with IFRIT JAMBE: BOEUF BURST!!";
    }
}
