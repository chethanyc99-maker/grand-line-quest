package com.grandline.entities;

import com.grandline.collections.Inventory;
import com.grandline.exceptions.GameExceptions.SkillCooldownException;
import com.grandline.interfaces.Capturable;
import com.grandline.interfaces.HakiUser;
import com.grandline.interfaces.Switchable;
import com.grandline.interfaces.Unlockable;
import java.util.HashSet;
import java.util.Set;

/**
 * Concrete Post-Timeskip Monkey D. Luffy entity.
 * Inheritance: Entity -> Pirate -> MonkeyDLuffy
 * Interfaces: Movable, Attackable, HakiUser, Capturable, Switchable
 */
public class MonkeyDLuffy extends Pirate implements HakiUser, Capturable, Switchable {
    public static final class RoadPoneglyph implements Unlockable {
        private final String id;
        private final String originSeason;
        private boolean unlocked;

        public RoadPoneglyph(String id, String originSeason) {
            this.id = id;
            this.originSeason = originSeason;
            this.unlocked = false;
        }

        @Override public String getId() { return id; }
        @Override public String getDisplayName() { return "Road Poneglyph (" + originSeason + ")"; }
        @Override public boolean isUnlocked() { return unlocked; }
        @Override public void unlock() { this.unlocked = true; }
        @Override public String toString() { return getDisplayName(); }
    }

    private final Inventory<RoadPoneglyph> poneglyphInventory = new Inventory<>(4);
    private final Set<String> capturedFlags = new HashSet<>();
    private double skill1Cooldown = 0.0;
    private double skill2Cooldown = 0.0;

    public MonkeyDLuffy(double x, double y, double z) {
        super("luffy_100", "Monkey D. Luffy", "Straw Hat Pirates", 3_000_000_000L, x, y, z);
    }

    @Override
    public void useRedHawk() throws SkillCooldownException {
        if (skill1Cooldown > 0) {
            throw new SkillCooldownException("Gum-Gum Red Hawk recharging (" + skill1Cooldown + "s left)");
        }
        skill1Cooldown = 3.0;
        hakiCharge = Math.max(20, hakiCharge - 18);
        System.out.println("[HakiUser] Monkey D. Luffy unleashed GUM-GUM RED HAWK -> DOOM!!");
    }

    @Override
    public void useHawkGatling() throws SkillCooldownException {
        if (skill2Cooldown > 0) {
            throw new SkillCooldownException("Gum-Gum Hawk Gatling recharging (" + skill2Cooldown + "s left)");
        }
        skill2Cooldown = 3.0;
        System.out.println("[HakiUser] Monkey D. Luffy unleashed GUM-GUM HAWK GATLING!");
    }

    @Override
    public void captureFlag(String flagId) {
        capturedFlags.add(flagId);
        System.out.println("[Capturable] Captured Treasure Flag " + flagId + " (" + capturedFlags.size() + "/3)");
    }

    @Override
    public boolean isFlagCaptured(String flagId) {
        return capturedFlags.contains(flagId);
    }

    public void tickCooldowns(double dt) {
        skill1Cooldown = Math.max(0, skill1Cooldown - dt);
        skill2Cooldown = Math.max(0, skill2Cooldown - dt);
    }

    @Override
    public void onTagIn() {
        System.out.println("  [Switchable.onTagIn()] Gear 5 Luffy bounces into combat!");
    }

    @Override
    public void onTagOut() {
        System.out.println("  [Switchable.onTagOut()] Gear 5 Luffy shifts to AI_COMPANION mode.");
    }

    @Override
    public String useSkillOne() {
        return name + " unleashes WHITE WHIP LIGHTNING STRIKE -> DOOM!!";
    }

    public Inventory<RoadPoneglyph> getPoneglyphInventory() { return poneglyphInventory; }
}
