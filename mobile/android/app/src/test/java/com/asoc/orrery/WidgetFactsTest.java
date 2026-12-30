package com.asoc.orrery;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import java.util.TimeZone;
import org.junit.Test;

public class WidgetFactsTest {

    private static final TimeZone IST = TimeZone.getTimeZone("Asia/Kolkata");
    private static final long NOON = 1798612200000L;                // 30 December 2026, 12:00 in India
    private static final long HOUR = 3600000L;

    @Test
    public void whatAWidgetShows() {
        assertEquals(WidgetFacts.View.NOT_SET_UP, WidgetFacts.view(false, 3, true));
        assertEquals(WidgetFacts.View.EMPTY, WidgetFacts.view(true, 0, true));
        assertEquals("hidden until someone presses Show", WidgetFacts.View.HIDDEN, WidgetFacts.view(true, 3, false));
        assertEquals(WidgetFacts.View.SHOWN, WidgetFacts.view(true, 3, true));
    }

    @Test
    public void lengthsAndSlots() {
        assertEquals("35m", WidgetFacts.length(35));
        assertEquals("1h 0m", WidgetFacts.length(60));
        assertEquals("2h 15m", WidgetFacts.length(135));
        assertEquals("0m", WidgetFacts.length(-4));
        assertEquals("2.5", WidgetFacts.slots(2.5));
        assertEquals("3", WidgetFacts.slots(3.0));
        assertEquals(83, WidgetFacts.taken(2.5, 3));
        assertEquals("a full day is full, not more", 100, WidgetFacts.taken(5, 3));
        assertEquals("no slots, no bar", -1, WidgetFacts.taken(1, 0));
    }

    @Test
    public void aDateThatPassedIsNotTheNextOne() {
        long[] at = { NOON - 1, NOON, NOON + 1, NOON + 5 };
        assertEquals(2, WidgetFacts.next(at, NOON));
        assertEquals(-1, WidgetFacts.next(at, NOON + 5));
        assertEquals(-1, WidgetFacts.next(new long[0], NOON));
    }

    @Test
    public void daysAreThePersonsOwn() {
        assertEquals(NOON, WidgetFacts.noon("2026-12-30", IST));
        assertEquals(NOON - 12 * HOUR, WidgetFacts.dayStart(NOON, IST));
        for (String no : new String[] { "", null, "30 Dec", "2026-1-3" }) assertEquals(0, WidgetFacts.noon(no, IST));
    }

    @Test
    public void onlyTheDaysOwnBlocks() {
        long[] at = { NOON - 13 * HOUR, NOON - 2 * HOUR - HOUR / 2, NOON + HOUR };
        float[] b = WidgetFacts.blocksOn(at, new int[] { 90, 50, 35 }, NOON, IST);
        assertArrayEquals("the one from the evening before is left out", new float[] { 9.5f, 50, 13, 35 }, b, 0.001f);
        assertEquals(85, WidgetFacts.minutes(b));
        assertEquals("tomorrow the ring is empty", 0, WidgetFacts.blocksOn(at, new int[] { 90, 50, 35 }, NOON + 24 * HOUR, IST).length);
    }
}
