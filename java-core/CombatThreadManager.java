package com.grandline.threads;

import java.util.concurrent.atomic.AtomicInteger;

/**
 * Multithreading Manager for OPBR-style combat, AI patrol, and flag capture loops.
 */
public class CombatThreadManager {
    private final AtomicInteger combatLoopTicks = new AtomicInteger(0);
    private final AtomicInteger enemyAiTicks = new AtomicInteger(0);
    private final AtomicInteger flagCaptureTicks = new AtomicInteger(0);
    private final AtomicInteger battleDirectorTicks = new AtomicInteger(0);
    private final AtomicInteger crowdInstancerTicks = new AtomicInteger(0);
    private volatile boolean running = false;

    private Thread combatThread;
    private Thread aiThread;
    private Thread flagThread;
    private Thread battleDirectorThread;
    private Thread crowdInstancerThread;

    public void startAll() {
        if (running) return;
        running = true;

        combatThread = new Thread(makeLoop(combatLoopTicks, 45), "CombatLoopThread");
        aiThread = new Thread(makeLoop(enemyAiTicks, 85), "EnemyAiThread");
        flagThread = new Thread(makeLoop(flagCaptureTicks, 120), "FlagCaptureThread");
        battleDirectorThread = new Thread(makeLoop(battleDirectorTicks, 100), "BattleDirectorThread");
        crowdInstancerThread = new Thread(makeLoop(crowdInstancerTicks, 60), "CrowdInstancerThread");

        combatThread.setDaemon(true);
        aiThread.setDaemon(true);
        flagThread.setDaemon(true);
        battleDirectorThread.setDaemon(true);
        crowdInstancerThread.setDaemon(true);

        combatThread.start();
        aiThread.start();
        flagThread.start();
        battleDirectorThread.start();
        crowdInstancerThread.start();
    }

    private Runnable makeLoop(AtomicInteger counter, long sleepMs) {
        return () -> {
            while (running) {
                counter.incrementAndGet();
                try {
                    Thread.sleep(sleepMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        };
    }

    public void stopAll() {
        running = false;
        stopOne(combatThread);
        stopOne(aiThread);
        stopOne(flagThread);
        stopOne(battleDirectorThread);
        stopOne(crowdInstancerThread);
    }

    private void stopOne(Thread t) {
        if (t != null) {
            t.interrupt();
            try { t.join(400); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        }
    }

    public int getCombatLoopTicks() { return combatLoopTicks.get(); }
    public int getEnemyAiTicks() { return enemyAiTicks.get(); }
    public int getFlagCaptureTicks() { return flagCaptureTicks.get(); }
    public int getBattleDirectorTicks() { return battleDirectorTicks.get(); }
    public int getCrowdInstancerTicks() { return crowdInstancerTicks.get(); }
}
