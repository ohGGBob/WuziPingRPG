package cn.wuziping.ember.tests;

import cn.wuziping.ember.*;

/** Open-world camps: an active camp refills, a purified camp stays quiet. */
public final class OpenWorldTests {
    private static int count;
    private static void check(boolean v,String s){if(!v)throw new AssertionError(s);count++;System.out.println("PASS "+s);}
    private static int campEnemies(Game g,int camp){
        int n=0;for(Game.Enemy e:g.enemies)if(e.campId==camp)n++;return n;
    }
    public static void main(String[] args){
        Game g=new Game();g.startOpen();
        OpenWorld.Camp camp=OpenWorld.CAMPS[0];
        g.x=camp.x+60;g.y=camp.y;g.invuln=999;
        for(int i=0;i<200;i++)g.world.tick(g,0.05f);
        int spawned=campEnemies(g,camp.id);
        check(spawned>0&&spawned<=4,"An active camp fills up to four masked enemies");
        int guard=0;
        while(g.world.campProgress[camp.id]<8&&guard++<40){
            Game.Enemy target=null;
            for(Game.Enemy e:g.enemies)if(e.campId==camp.id){target=e;break;}
            if(target==null){for(int i=0;i<20;i++)g.world.tick(g,0.05f);continue;}
            g.damageEnemy(target,100000,false);
        }
        check((g.world.clearedCamps&(1<<camp.id))!=0,"Eight camp kills mark that camp purified");
        int after=campEnemies(g,camp.id);
        for(int i=0;i<200;i++)g.world.tick(g,0.05f);
        check(campEnemies(g,camp.id)==after,"A purified camp does not spawn replacements");
        Game quiet=new Game();quiet.startOpen();
        quiet.x=camp.x+60;quiet.y=camp.y;
        quiet.world.clearedCamps|=1<<camp.id;
        for(int i=0;i<200;i++)quiet.world.tick(quiet,0.05f);
        check(campEnemies(quiet,camp.id)==0,"Standing beside an already purified camp stays empty");
        System.out.println("ALL "+count+" OPEN WORLD CHECKS PASSED");
    }
}
