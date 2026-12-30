package com.asoc.orrery;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.Intent;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.asystemofcells.widgetkit.Face;
import com.asystemofcells.widgetkit.Snapshot;
import com.asystemofcells.widgetkit.WidgetKit;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;

/** What the home screen widgets say with no workspace, an empty one, a full one, and before and after Show. */
@RunWith(AndroidJUnit4.class)
public class WidgetsTest {

    private static final int ID = 987654;
    private final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();

    private void show(boolean on) { c.getSharedPreferences("widget_kit", Context.MODE_PRIVATE).edit().putBoolean(ID + ":show", on).commit(); }

    @After
    public void clean() {
        Snapshot.forget(c, OrreryWidgets.FILE);
        c.getSharedPreferences("widget_kit", Context.MODE_PRIVATE).edit().remove(ID + ":show").commit();
    }

    private static String words(Face f) {
        StringBuilder b = new StringBuilder(f.label + "|" + f.title + "|" + f.body + "|" + f.says);
        for (Face.Row r : f.rows) b.append("|").append(r.title);
        return b.toString();
    }

    private Face[] all() {
        return new Face[] { new OrreryWidgets.Needs().face(c, ID), new OrreryWidgets.Plan().face(c, ID), new OrreryWidgets.Dates().face(c, ID), new OrreryWidgets.Board().face(c, ID),
            new OrreryWidgets.Focus().face(c, ID), new OrreryWidgets.Sky().face(c, ID), new OrreryWidgets.Measures().face(c, ID), new OrreryWidgets.Fortnight().face(c, ID) };
    }

    @Test
    public void withNothingKeptItSaysSo() {
        Snapshot.forget(c, OrreryWidgets.FILE);
        assertEquals("Set up", new OrreryWidgets.Needs().face(c, ID).title);
        assertEquals("Set up", new OrreryWidgets.Board().face(c, ID).title);
        assertEquals("None", new OrreryWidgets.Measures().face(c, ID).title);
        assertTrue(OrreryWidgets.keep(c, "{\"v\":1,\"own\":true,\"needs\":{\"n\":0,\"list\":[]},\"plan\":{\"day\":\"2026-12-30\",\"n\":0,\"cap\":2,\"used\":0,\"list\":[]},\"dates\":{\"n\":0,\"list\":[]},\"board\":{},\"sky\":{\"n\":0,\"list\":[]},\"focus\":[]}"));
        assertEquals("Nothing", new OrreryWidgets.Needs().face(c, ID).title);
        assertEquals("Nothing", new OrreryWidgets.Plan().face(c, ID).title);
        assertEquals("None", new OrreryWidgets.Dates().face(c, ID).title);
        assertEquals("Nothing", new OrreryWidgets.Board().face(c, ID).title);
        for (Face f : all()) assertFalse("something to say: " + f.label, f.title.isEmpty());
    }

    @Test
    public void titlesAndFiguresWaitForShow() {
        long later = System.currentTimeMillis() + 5 * 86400000L, gone = System.currentTimeMillis() - 86400000L;
        String days = "-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,4000,6240";
        assertTrue(OrreryWidgets.keep(c, "{\"v\":1,\"own\":true,\"needs\":{\"n\":1,\"list\":[{\"t\":\"Lamp order\",\"at\":" + later + "}]},"
            + "\"plan\":{\"day\":\"2026-12-30\",\"n\":1,\"cap\":2,\"used\":1,\"list\":[{\"t\":\"Harbour map\",\"k\":\"task\",\"at\":0}]},"
            + "\"dates\":{\"n\":2,\"list\":[{\"t\":\"Passed night\",\"at\":" + gone + ",\"open\":0},{\"t\":\"Lantern night\",\"at\":" + later + ",\"open\":2}]},"
            + "\"measures\":{\"day\":\"2026-12-30\",\"list\":[{\"k\":\"steps\",\"v\":\"6,240\"}]},\"fortnight\":{\"k\":\"steps\",\"v\":\"6,240\",\"src\":\"garmin\",\"day\":\"2026-12-30\",\"to\":\"2026-12-30\",\"days\":[" + days + "]}}"));
        String[] secret = { "Lamp order", "Harbour map", "Lantern night", "6,240", "Passed night" };
        show(false);
        for (Face f : all()) for (String s : secret) assertFalse(words(f), words(f).contains(s));
        show(true);
        assertTrue(words(new OrreryWidgets.Needs().face(c, ID)).contains("Lamp order"));
        assertTrue(words(new OrreryWidgets.Plan().face(c, ID)).contains("Harbour map"));
        String dates = words(new OrreryWidgets.Dates().face(c, ID));
        assertTrue(dates, dates.contains("Lantern night") && !dates.contains("Passed night"));
        assertTrue(words(new OrreryWidgets.Measures().face(c, ID)).contains("6,240"));
        assertEquals("6,240", new OrreryWidgets.Fortnight().face(c, ID).title);
    }

    @Test
    public void aPressIsOneWordAndRunsOnce() {
        Intent i = new Intent(Intent.ACTION_VIEW).putExtra(WidgetKit.EXTRA_OPEN, "board");
        assertEquals("board", OrreryWidgets.asked(i));
        assertNull("not a second time", OrreryWidgets.asked(i));
        assertNull("not from the recent apps", OrreryWidgets.asked(new Intent(Intent.ACTION_VIEW).putExtra(WidgetKit.EXTRA_OPEN, "start").addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)));
        assertNull("not from the launcher", OrreryWidgets.asked(new Intent(Intent.ACTION_MAIN).putExtra(WidgetKit.EXTRA_OPEN, "start")));
    }
}
