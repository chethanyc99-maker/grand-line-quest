package com.grandline.interfaces;

/**
 * Interface for Straw Hat crewmates capable of triggering signature Assist Skills.
 */
public interface Assistable {
    String triggerAssist();
    String getAssistSkillName();
    double getAssistCooldownSeconds();
}
