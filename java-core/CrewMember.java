package com.grandline.entities;

import com.grandline.interfaces.Assistable;

/**
 * Base class for recruited Straw Hat Crew members supporting assist skills.
 */
public class CrewMember extends Pirate implements Assistable {
    protected String role;
    protected String assistSkillName;
    protected double cooldownSeconds;
    protected String unlockSeasonId;

    public CrewMember(
            String id,
            String name,
            String role,
            String assistSkillName,
            double cooldownSeconds,
            String unlockSeasonId,
            long bounty
    ) {
        super(id, name, "Straw Hat Pirates", bounty, 0, 1.25, 22);
        this.role = role;
        this.assistSkillName = assistSkillName;
        this.cooldownSeconds = cooldownSeconds;
        this.unlockSeasonId = unlockSeasonId;
    }

    @Override
    public String triggerAssist() {
        return name + " unleashes " + assistSkillName + "!";
    }

    @Override
    public String getAssistSkillName() {
        return assistSkillName;
    }

    @Override
    public double getAssistCooldownSeconds() {
        return cooldownSeconds;
    }

    public String getRole() { return role; }
    public String getUnlockSeasonId() { return unlockSeasonId; }
}
