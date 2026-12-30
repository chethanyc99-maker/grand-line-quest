package com.grandline.entities;

import com.grandline.exceptions.GameExceptions.SkillCooldownException;
import com.grandline.interfaces.Attackable;
import com.grandline.interfaces.HakiUser;

/**
 * Towering Admiral Boss deployed during Marineford Summit War.
 * Demonstrates multilevel inheritance (Entity -> MarineEnemy -> AdmiralBoss -> Magma/Ice/LightAdmiral)
 * and dual interface implementation (Attackable, HakiUser).
 */
public class AdmiralBoss extends MarineEnemy implements Attackable, HakiUser {
    private final int maxHp;
    private final String element;
    private int hakiCharge = 100;
    private boolean meteorUnlocked = false;
    private long lastMeteorTimeMs = 0L;

    public AdmiralBoss(String id, String name, String element, int maxHp, double x, double y, double z) {
        super(id, name, "SCAFFOLD", maxHp, x, y, z);
        this.maxHp = maxHp;
        this.element = element;
    }

    public AdmiralBoss(String id, String name, int maxHp, double x, double y, double z) {
        this(id, name, "MAGMA", maxHp, x, y, z);
    }

    @Override
    public int attackCombo(int hitStep) {
        return magmaLungePunch();
    }

    public int magmaLungePunch() {
        hakiCharge = Math.max(0, hakiCharge - 12);
        return 24;
    }

    public boolean canTriggerMeteorVolcano() {
        return getHp() <= maxHp / 2;
    }

    public void meteorVolcano() throws SkillCooldownException {
        if (!canTriggerMeteorVolcano()) {
            throw new SkillCooldownException("Meteor Volcano unlocks below 50% Admiral HP.");
        }
        long now = System.currentTimeMillis();
        if (now - lastMeteorTimeMs < 6000L) {
            throw new SkillCooldownException("Meteor Volcano is recharging.");
        }
        lastMeteorTimeMs = now;
        meteorUnlocked = true;
        hakiCharge = Math.max(0, hakiCharge - 25);
    }

    @Override
    public void useRedHawk() throws SkillCooldownException {
        magmaLungePunch();
    }

    @Override
    public void useHawkGatling() throws SkillCooldownException {
        meteorVolcano();
    }

    @Override
    public int getHakiCharge() {
        return hakiCharge;
    }

    public int getMaxHp() {
        return maxHp;
    }

    public String getElement() {
        return element;
    }

    public boolean isMeteorUnlocked() {
        return meteorUnlocked;
    }

    /** Akainu — Fleet Threat Magma Admiral */
    public static class MagmaAdmiral extends AdmiralBoss {
        public MagmaAdmiral(double x, double y, double z) {
            super("boss_akainu", "Magma Admiral (Akainu)", "MAGMA", 1100, x, y, z);
        }

        public int greatEruption() {
            return 28;
        }
    }

    /** Aokiji — Ice Age Admiral */
    public static class IceAdmiral extends AdmiralBoss {
        public IceAdmiral(double x, double y, double z) {
            super("boss_aokiji", "Ice Admiral (Aokiji)", "ICE", 380, x, y, z);
        }

        public int iceAge() {
            return 16;
        }
    }

    /** Kizaru — Light Admiral */
    public static class LightAdmiral extends AdmiralBoss {
        public LightAdmiral(double x, double y, double z) {
            super("boss_kizaru", "Light Admiral (Kizaru)", "LIGHT", 380, x, y, z);
        }

        public int yasakaniMagatama() {
            return 18;
        }
    }
}
