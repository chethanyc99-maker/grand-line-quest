package com.grandline.interfaces;

/**
 * Capability interface for collectable artifacts and unlockable islands (Poneglyphs, Islands).
 */
public interface Unlockable {
    String getId();
    String getDisplayName();
    boolean isUnlocked();
    void unlock();
}
