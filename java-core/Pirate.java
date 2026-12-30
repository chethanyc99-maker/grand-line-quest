package com.grandline.entities;

import com.grandline.interfaces.Attackable;

/**
 * Intermediate class representing a Pirate fighter with bounty, HP, and Haki charge.
 */
public class Pirate extends Entity implements Attackable {
    protected String crewName;
    protected long bounty;
    protected int hp;
    protected int hakiCharge;

    public Pirate(String id, String name, String crewName, long bounty, double x, double y, double z) {
        super(id, name, x, y, z);
        this.crewName = crewName;
        this.bounty = bounty;
        this.hp = 100;
        this.hakiCharge = 95;
    }

    @Override
    public int attackCombo(int hitStep) {
        return hitStep == 3 ? 34 : 20;
    }

    @Override
    public void takeDamage(int amount) {
        this.hp = Math.max(0, this.hp - amount);
    }

    @Override
    public int getHp() { return hp; }

    public int getHakiCharge() { return hakiCharge; }
    public String getCrewName() { return crewName; }
    public long getBounty() { return bounty; }

    @Override
    public void update(double dt) {}
}
