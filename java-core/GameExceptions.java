package com.grandline.exceptions;

/**
 * Custom and Chained Exceptions for Grand Line Quest: Bounty & Voyage.
 */
public final class GameExceptions {
    private GameExceptions() {}

    public static class GameException extends Exception {
        public GameException(String message) { super(message); }
        public GameException(String message, Throwable cause) { super(message, cause); }
    }

    public static class SkillCooldownException extends GameException {
        public SkillCooldownException(String message) { super(message); }
    }

    public static class PreviousSeasonIncompleteException extends GameException {
        public PreviousSeasonIncompleteException(String message) { super(message); }
    }

    public static class MissingPoneglyphException extends GameException {
        public MissingPoneglyphException(String message) { super(message); }
    }

    public static class SeasonLockedException extends GameException {
        public SeasonLockedException(String seasonId, Throwable cause) {
            super("Cannot sail to " + seasonId + " (SeasonState.LOCKED)", cause);
        }
    }
}
