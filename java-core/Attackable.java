package com.grandline.interfaces;

/**
 * Combat capability interface for normal attack combos and knockback strikes.
 */
public interface Attackable {
    int attackCombo(int hitStep);
    void takeDamage(int amount);
    int getHp();
}
