package com.grandline.interfaces;

/**
 * Treasure flag capture objective interface for OPBR-style island battles.
 */
public interface Capturable {
    void captureFlag(String flagId);
    boolean isFlagCaptured(String flagId);
}
