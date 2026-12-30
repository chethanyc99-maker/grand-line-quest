package com.grandline.entities;

import com.grandline.interfaces.Attackable;

/**
 * Enemy AI Marine/Pirate defender patrolling Treasure Flags A, B, C.
 */
public class MarineEnemy extends Entity implements Attackable {
    private final String assignedFlag;
    private int hp;
    private boolean telegraphing;

    public MarineEnemy(String id, String name, String assignedFlag, int maxHp, double x, double y, double z) {
        super(id, name, x, y, z);
        this.assignedFlag = assignedFlag;
        this.hp = maxHp;
        this.telegraphing = false;
    }

    @Override
    public int attackCombo(int hitStep) { return 14; }

    @Override
    public void takeDamage(int amount) {
        this.hp = Math.max(0, this.hp - amount);
    }

    @Override
    public int getHp() { return hp; }

    public String getAssignedFlag() { return assignedFlag; }
    public boolean isTelegraphing() { return telegraphing; }
    public void setTelegraphing(boolean flag) { this.telegraphing = flag; }

    @Override
    public void update(double dt) {}
}
