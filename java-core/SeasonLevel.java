package com.grandline.world;

import com.grandline.interfaces.Unlockable;
import com.grandline.state.SeasonState;

/**
 * Data-driven Season island definition mirroring entries in src/data/seasons.json.
 */
public class SeasonLevel implements Unlockable {
    private final String id;
    private final String name;
    private final String biome;
    private final String puzzleType;
    private final boolean awardsPoneglyph;
    private SeasonState state;

    public SeasonLevel(String id, String name, String biome, String puzzleType, boolean awardsPoneglyph, SeasonState initialState) {
        this.id = id;
        this.name = name;
        this.biome = biome;
        this.puzzleType = puzzleType;
        this.awardsPoneglyph = awardsPoneglyph;
        this.state = initialState;
    }

    @Override
    public String getId() { return id; }

    @Override
    public String getDisplayName() { return name; }

    @Override
    public boolean isUnlocked() { return state.isPlayable(); }

    @Override
    public void unlock() {
        if (this.state == SeasonState.LOCKED) {
            this.state = SeasonState.ACTIVE;
        }
    }

    public String getBiome() { return biome; }
    public String getPuzzleType() { return puzzleType; }
    public boolean isAwardsPoneglyph() { return awardsPoneglyph; }
    public SeasonState getState() { return state; }

    public void setState(SeasonState state) {
        this.state = state;
    }
}
