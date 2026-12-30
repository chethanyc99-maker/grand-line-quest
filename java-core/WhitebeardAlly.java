package com.grandline.entities;

import com.grandline.exceptions.GameExceptions.SkillCooldownException;
import com.grandline.interfaces.HakiUser;

/**
 * Towering Whitebeard Ally who fights alongside Luffy on the Marineford ice bay.
 * Extends Pirate and implements HakiUser to unleash Tremor-Tremor Quake Shockwaves.
 */
public class WhitebeardAlly extends Pirate implements HakiUser {
    private int hakiCharge = 100;
    private long lastQuakeMs = 0L;

    public WhitebeardAlly(double x, double y, double z) {
        super("wb_ally", "Edward Newgate (Whitebeard)", "Whitebeard Pirates", 5046000000L, x, y, z);
    }

    public int useQuakeShockwave() throws SkillCooldownException {
        long now = System.currentTimeMillis();
        if (now - lastQuakeMs < 4000L) {
            throw new SkillCooldownException("Quake Shockwave recharging.");
        }
        lastQuakeMs = now;
        hakiCharge = Math.max(0, hakiCharge - 20);
        return 42;
    }

    @Override
    public void useRedHawk() throws SkillCooldownException {
        useQuakeShockwave();
    }

    @Override
    public void useHawkGatling() throws SkillCooldownException {
        useQuakeShockwave();
    }

    @Override
    public int getHakiCharge() {
        return hakiCharge;
    }

    @Override
    public void update(double dt) {}
}
