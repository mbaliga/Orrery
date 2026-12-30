package com.asoc.orrery;

import java.util.Calendar;
import java.util.TimeZone;

/** The sums behind the widgets: plain Java, so they are tested without a phone. */
final class WidgetFacts {

    /** What a widget shows of something that isn't for everyone who sees the phone. */
    enum View { NOT_SET_UP, EMPTY, HIDDEN, SHOWN }

    private WidgetFacts() { }

    static View view(boolean own, int count, boolean show) {
        return !own ? View.NOT_SET_UP : count <= 0 ? View.EMPTY : show ? View.SHOWN : View.HIDDEN;
    }

    /** "1h 40m" and "35m", as the page writes them. */
    static String length(int minutes) {
        int m = Math.max(0, minutes);
        return m >= 60 ? m / 60 + "h " + m % 60 + "m" : m + "m";
    }

    /** "2.5", or "3" when there is no half. */
    static String slots(double n) {
        double r = Math.round(n * 10) / 10.0;
        return r == Math.rint(r) ? String.valueOf((long) r) : String.valueOf(r);
    }

    /** How much of the day is taken, 0 to 100; -1 when the day has no room to measure against. */
    static int taken(double used, double cap) {
        return cap <= 0 ? -1 : (int) Math.round(Math.min(1, Math.max(0, used / cap)) * 100);
    }

    /** The first moment that is still ahead, or -1. The list is in order; time has passed since it was written. */
    static int next(long[] at, long now) {
        for (int i = 0; i < at.length; i++) if (at[i] > now) return i;
        return -1;
    }

    /** Midnight at the start of the day that holds {@code at}. */
    static long dayStart(long at, TimeZone zone) {
        Calendar c = Calendar.getInstance(zone);
        c.setTimeInMillis(at);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** Noon of "2026-12-30", or 0 when it isn't a day. */
    static long noon(String day, TimeZone zone) {
        if (day == null || !day.matches("\\d{4}-\\d{2}-\\d{2}")) return 0;
        Calendar c = Calendar.getInstance(zone);
        c.clear();
        c.set(Integer.parseInt(day.substring(0, 4)), Integer.parseInt(day.substring(5, 7)) - 1, Integer.parseInt(day.substring(8)), 12, 0, 0);
        return c.getTimeInMillis();
    }

    /** The blocks that began on the day of {@code now}, as pairs: the hour they began (14.5 is half past two) and minutes. */
    static float[] blocksOn(long[] at, int[] min, long now, TimeZone zone) {
        long from = dayStart(now, zone);
        float[] all = new float[at.length * 2];
        int n = 0;
        for (int i = 0; i < at.length; i++) {
            if (dayStart(at[i], zone) != from) continue;
            all[n++] = (at[i] - from) / 3600000f;
            all[n++] = min[i];
        }
        return java.util.Arrays.copyOf(all, n);
    }

    static int minutes(float[] blocks) {
        int sum = 0;
        for (int i = 1; i < blocks.length; i += 2) sum += Math.round(blocks[i]);
        return sum;
    }
}
