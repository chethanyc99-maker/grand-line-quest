package com.grandline.interfaces;

/**
 * Interface enabling live OPBR tag-team character switching with runtime polymorphism.
 */
public interface Switchable {
    void onTagIn();
    void onTagOut();
    String useSkillOne();
}
