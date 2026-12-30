package com.grandline.state;

/**
 * Campaign season progression state mirrored in LevelManager.js and JavaOopHud.js.
 */
public enum SeasonState {
    LOCKED("Locked - Requires previous season completion"),
    ACTIVE("Active - Solve biome puzzle"),
    PUZZLE_SOLVED("Puzzle Solved - Claim season reward"),
    CLEARED("Cleared - Board Thousand Sunny to sail");

    private final String description;

    SeasonState(String description) {
        this.description = description;
    }

    public String getDescription() {
        return description;
    }

    public boolean isPlayable() {
        return this != LOCKED;
    }
}
