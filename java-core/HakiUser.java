package com.grandline.interfaces;

import com.grandline.exceptions.GameExceptions.SkillCooldownException;

/**
 * Haki special skills interface implemented by MonkeyDLuffy.
 */
public interface HakiUser {
    void useRedHawk() throws SkillCooldownException;
    void useHawkGatling() throws SkillCooldownException;
    int getHakiCharge();
}
