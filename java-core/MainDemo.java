package com.grandline;

import com.grandline.crew.CrewRoster;
import com.grandline.crew.PartySwitchManager;
import com.grandline.entities.AdmiralBoss;
import com.grandline.entities.AdmiralBoss.IceAdmiral;
import com.grandline.entities.AdmiralBoss.LightAdmiral;
import com.grandline.entities.AdmiralBoss.MagmaAdmiral;
import com.grandline.entities.BlackLegStriker;
import com.grandline.entities.CrewMember;
import com.grandline.entities.Doctor;
import com.grandline.entities.MarineEnemy;
import com.grandline.entities.MonkeyDLuffy;
import com.grandline.entities.MonkeyDLuffy.RoadPoneglyph;
import com.grandline.entities.Navigator;
import com.grandline.entities.Pirate;
import com.grandline.entities.Swordsman;
import com.grandline.entities.WhitebeardAlly;
import com.grandline.interfaces.Switchable;
import com.grandline.exceptions.GameExceptions.*;
import com.grandline.state.BattlePhase;
import com.grandline.state.SeasonState;
import com.grandline.state.WarStage;
import com.grandline.threads.CombatThreadManager;
import com.grandline.world.SeasonLevel;

public class MainDemo {
    public static void main(String[] args) throws InterruptedException {
        System.out.println("=== GRAND LINE QUEST: BOUNTY & VOYAGE JAVA DEMO ===");

        CombatThreadManager threads = new CombatThreadManager();
        threads.startAll();

        MonkeyDLuffy luffy = new MonkeyDLuffy(0, 1.2, 22);
        MarineEnemy marine = new MarineEnemy("m1", "Marine Defender", "B", 100, 0, 1.2, -2);
        SeasonLevel s01 = new SeasonLevel("S01", "East Blue", "coastal", "bountyCapture", false, SeasonState.ACTIVE);
        SeasonLevel s02 = new SeasonLevel("S02", "Entering the Grand Line", "coastal", "bountyCapture", false, SeasonState.LOCKED);

        System.out.println("Inheritance: Entity -> Pirate -> " + luffy.getClass().getSimpleName());
        int dmg = luffy.attackCombo(3);
        marine.takeDamage(dmg);
        System.out.println("3-Hit Combo dealt " + dmg + " dmg -> Marine HP: " + marine.getHp());

        // Use Red Hawk & demonstrate SkillCooldownException
        try {
            luffy.useRedHawk();
            luffy.useRedHawk(); // Immediately triggers SkillCooldownException!
        } catch (SkillCooldownException ex) {
            System.out.println("[EXCEPTION] " + ex.getClass().getSimpleName() + ": " + ex.getMessage());
        }

        // Capture flags A, B, C
        luffy.captureFlag("A");
        luffy.captureFlag("B");
        luffy.captureFlag("C");
        s01.setState(SeasonState.CLEARED);

        // Chained exception for locked season
        try {
            throw new SeasonLockedException(s02.getId(), new PreviousSeasonIncompleteException("Unlock required"));
        } catch (SeasonLockedException ex) {
            System.out.println("[CHAINED] " + ex.getMessage() + " -> Caused by: " + ex.getCause().getClass().getSimpleName());
        }

        // Generic Inventory<RoadPoneglyph>
        luffy.getPoneglyphInventory().add(new RoadPoneglyph("rp_1", "Zou"));
        luffy.getPoneglyphInventory().add(new RoadPoneglyph("rp_2", "Whole Cake"));
        luffy.getPoneglyphInventory().add(new RoadPoneglyph("rp_3", "Wano"));
        luffy.getPoneglyphInventory().add(new RoadPoneglyph("rp_4", "Egghead"));
        System.out.println("Inventory<RoadPoneglyph>: " + luffy.getPoneglyphInventory().count() + "/4");

        // Straw Hat CrewRoster<CrewMember> & Assistable polymorphism demo
        CrewRoster<CrewMember> roster = new CrewRoster<>();
        Swordsman zoro = new Swordsman("zoro", "Roronoa Zoro", "S01", 1111000000L);
        Navigator nami = new Navigator("nami", "Nami", "S01", 366000000L);
        Doctor chopper = new Doctor("chopper", "Tony Tony Chopper", "S03", 1000L);
        roster.recruit(zoro);
        roster.recruit(nami);
        roster.recruit(chopper);
        roster.equip(zoro);
        roster.equip(chopper);
        System.out.println("CrewRoster<Pirate>: " + roster.count() + " recruited | active: " + roster.getActiveParty().size() + "/2");
        for (CrewMember cm : roster.getActiveParty()) {
            System.out.println("  [ASSIST] " + cm.triggerAssist());
        }

        // OPBR Live Tag-Team Polymorphism Demo (Luffy -> Zoro -> Sanji -> Luffy)
        BlackLegStriker sanji = new BlackLegStriker("sanji", "Vinsmoke Sanji", "S01", 1032000000L);
        PartySwitchManager<Switchable> tagTeam = new PartySwitchManager<>();
        tagTeam.addFighter(luffy);
        tagTeam.addFighter(zoro);
        tagTeam.addFighter(sanji);
        System.out.println("Tag-Team Skill 1 (Slot 0): " + tagTeam.invokeActiveSkillOne());
        tagTeam.switchTo(1);
        System.out.println("Tag-Team Skill 1 (Slot 1): " + tagTeam.invokeActiveSkillOne());
        tagTeam.switchTo(2);
        System.out.println("Tag-Team Skill 1 (Slot 2): " + tagTeam.invokeActiveSkillOne());
        tagTeam.switchTo(0);

        // Marineford Summit War 4-Stage Demo (Season 14)
        WhitebeardAlly whitebeard = new WhitebeardAlly(0, 1.32, 16);
        IceAdmiral aokiji = new IceAdmiral(-8, 1.32, -2);
        LightAdmiral kizaru = new LightAdmiral(8, 1.32, -2);
        MagmaAdmiral akainu = new MagmaAdmiral(0, 1.32, -10.8);
        akainu.takeDamage(600);
        try {
            int quakeDmg = whitebeard.useQuakeShockwave();
            akainu.meteorVolcano();
            System.out.println("Summit War " + WarStage.STAGE_3_AKAINU + " -> Whitebeard Quake:" + quakeDmg
                    + " | Aokiji:" + aokiji.getElement() + " | Kizaru:" + kizaru.getElement()
                    + " | Akainu HP:" + akainu.getHp() + "/" + akainu.getMaxHp());
        } catch (SkillCooldownException ex) {
            System.out.println("[ADMIRAL] " + ex.getMessage());
        }
        WarStage finalStage = WarStage.VICTORY;

        Thread.sleep(280);
        System.out.printf("Threads -> Combat:#%d | AI:#%d | Flag:#%d | Director:#%d | CrowdInstancer:#%d (100 units / 3 draws)%n",
                threads.getCombatLoopTicks(), threads.getEnemyAiTicks(), threads.getFlagCaptureTicks(),
                threads.getBattleDirectorTicks(), threads.getCrowdInstancerTicks());
        System.out.println("Final WarStage: " + finalStage);
        threads.stopAll();
        System.out.println("=== JAVA DEMO COMPLETE ===");
    }
}
