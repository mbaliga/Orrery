package com.asoc.orrery;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.text.format.DateFormat;
import com.asystemofcells.widgetkit.Face;
import com.asystemofcells.widgetkit.KitWidget;
import com.asystemofcells.widgetkit.Snapshot;
import com.asystemofcells.widgetkit.WidgetKit;
import com.asystemofcells.widgetkit.WidgetSwitch;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Orrery's home screen widgets (docs/WIDGETS.md). The page leaves a short summary behind when something changes
 * (web/src/homescreen.js) and each widget draws from it, with the app closed. No timer, no network, no permission.
 *
 * Titles, and the figures of your body, are shown only after a press on that widget's own Show button. A widget is not
 * redrawn at midnight, so nothing here says "today" or "in 3 days": every day is written out and stays true.
 */
public final class OrreryWidgets {

    static final String FILE = "orrery";
    private static final String SHOW = "show";

    private OrreryWidgets() { }

    // ---- what the shell calls

    /** Which part of the summary each widget draws. */
    private static final Object[][] PARTS = {
        { Needs.class, "needs" }, { Plan.class, "plan" }, { Dates.class, "dates" }, { Board.class, "board" }, { Focus.class, "focus" },
        { Sky.class, "sky" }, { Measures.class, "measures" }, { Fortnight.class, "fortnight" }, { Add.class, "" }
    };

    @SuppressWarnings("unchecked")
    private static Class<? extends KitWidget>[] kinds(JSONObject was, JSONObject now) {
        List<Class<? extends KitWidget>> out = new ArrayList<>();
        boolean all = was == null || was.optBoolean("own") != now.optBoolean("own");
        for (Object[] p : PARTS) if (all || !String.valueOf(was.opt((String) p[1])).equals(String.valueOf(now.opt((String) p[1])))) out.add((Class<? extends KitWidget>) p[0]);
        return out.toArray(new Class[0]);
    }

    @SuppressWarnings("unchecked")
    static Class<? extends KitWidget>[] all() {
        Class<? extends KitWidget>[] out = new Class[PARTS.length];
        for (int i = 0; i < out.length; i++) out[i] = (Class<? extends KitWidget>) PARTS[i][0];
        return out;
    }

    /** Keep a new summary and redraw only the widgets whose part of it changed. */
    static synchronized boolean keep(Context c, String json) {
        try {
            JSONObject was = Snapshot.read(c, FILE), now = new JSONObject(json);
            Class<? extends KitWidget>[] changed = kinds(was, now);
            if (changed.length == 0) return true;
            now.put("at", System.currentTimeMillis());
            if (!Snapshot.write(c, FILE, now.toString())) return false;
            WidgetKit.refresh(c, changed);
            return true;
        } catch (org.json.JSONException e) {
            return false;
        }
    }

    /** Once, when the app starts: follow the reader's text size, and hand the launcher its pictures. */
    static void start(Context context) {
        Context c = context.getApplicationContext();
        if (!started) WidgetKit.followTextSize(c, all());
        started = true;
        new Thread(() -> WidgetKit.offerPreviews(c, all()), "widget-previews").start();
    }
    private static boolean started;

    /** What a press on a widget asked for, or null. The page checks it against its own list. A press runs once: opening the app
     *  again from the recent apps hands over the same intent, and that is not a press. */
    static String asked(Intent i) {
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return null;
        String what = i.getStringExtra(WidgetKit.EXTRA_OPEN);
        i.removeExtra(WidgetKit.EXTRA_OPEN);
        return what == null || what.length() > 20 ? null : what;
    }

    // ---- reading and saying

    private static JSONObject read(Context c) { JSONObject o = Snapshot.read(c, FILE); return o == null ? new JSONObject() : o; }
    private static JSONObject part(JSONObject o, String k) { JSONObject x = o.optJSONObject(k); return x == null ? new JSONObject() : x; }
    private static JSONArray list(JSONObject o, String k) { JSONArray x = o.optJSONArray(k); return x == null ? new JSONArray() : x; }
    private static JSONObject item(JSONArray a, int i) { JSONObject x = a.optJSONObject(i); return x == null ? new JSONObject() : x; }

    private static PendingIntent open(Context c, String what) { return WidgetKit.open(c, MainActivity.class, what); }
    private static boolean shown(Context c, int id) { return WidgetSwitch.on(c, id, SHOW); }
    private static boolean large(Context c) { return c.getResources().getConfiguration().fontScale > 1.15f; }

    private static String date(Context c, String shape, long at) {
        Locale l = c.getResources().getConfiguration().getLocales().get(0);
        return DateFormat.format(DateFormat.getBestDateTimePattern(l, shape), new Date(at)).toString();
    }
    private static String day(Context c, long at) { return at <= 0 ? "" : date(c, "dMMM", at); }
    private static String time(Context c, long at) { return DateFormat.getTimeFormat(c).format(new Date(at)); }
    /** When the summary was written, with its day, since nobody redraws the widget tomorrow. */
    private static String asOf(Context c, JSONObject all) {
        long at = all.optLong("at");
        return at <= 0 ? "" : c.getString(R.string.ow_day_time, day(c, at), time(c, at));
    }

    private static Face plain(Context c, int label, int glyph, String open) {
        return new Face().label(c.getString(label)).glyph(glyph).tap(open(c, open));
    }
    private static Face setUp(Context c, int label, int glyph) {
        return plain(c, label, glyph, "app").title(c.getString(R.string.ow_set_up)).body(c.getString(R.string.ow_set_up_body));
    }
    private static Face showPad(Context c, Face f, int id, boolean shown, int show, int hide) {
        return f.pad(new Face.Pad(shown ? R.drawable.ow_hide : R.drawable.ow_show, c.getString(shown ? hide : show), id == 0 ? null : WidgetSwitch.press(c, id, SHOW)));
    }
    /** A screen reader hears the whole list, however much of it fits. */
    private static Face speakRows(Face f, String first) {
        StringBuilder b = new StringBuilder(first);
        for (Face.Row r : f.rows) b.append(". ").append(r.title).append(r.trail.isEmpty() ? "" : ", " + r.trail);
        return f.says(b.toString());
    }

    abstract static class Base extends KitWidget {
        /** A list needs its width: titles in a narrow one stand alone, without the mark and the day beside them. */
        static boolean narrow(Context c, int id) { int w = room(c, id, AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH); return w > 0 && w < 200; }
        /** One line and nothing else. */
        static boolean low(Context c, int id) { int h = room(c, id, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT); return h > 0 && h < 76; }
        private static int room(Context c, int id, String side) {
            Bundle b = id == 0 ? null : AppWidgetManager.getInstance(c).getAppWidgetOptions(id);
            return b == null ? 0 : b.getInt(side);
        }
        /** Someone made it wider or narrower. */
        @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) { onUpdate(c, m, new int[] { id }); }

        @Override protected Face trouble(Context c) {
            return plain(c, R.string.app_name, R.drawable.ow_sky, "app").title(c.getString(R.string.ow_trouble)).body(c.getString(R.string.ow_trouble_body));
        }
    }

    // ---- the widgets

    /** Decisions and checks only you can clear. */
    public static final class Needs extends Base {
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "needs");
            JSONArray l = list(s, "list");
            int n = s.optInt("n");
            WidgetFacts.View v = WidgetFacts.view(all.optBoolean("own"), n, shown(c, id));
            if (v == WidgetFacts.View.NOT_SET_UP) return setUp(c, R.string.ow_needs, R.drawable.ow_gate);
            Face f = plain(c, R.string.ow_needs, R.drawable.ow_gate, "needs").asOf(asOf(c, all));
            if (v == WidgetFacts.View.EMPTY) return f.title(c.getString(R.string.ow_nothing)).body(c.getString(R.string.ow_needs_none));
            if (v == WidgetFacts.View.HIDDEN) {
                long soon = item(l, 0).optLong("at");
                f.title(c.getString(R.string.ow_waiting, n)).body(soon > 0 ? c.getString(R.string.ow_nearest, day(c, soon)) : c.getString(R.string.ow_no_day));
                return showPad(c, f, id, false, R.string.ow_show_titles, R.string.ow_hide_titles);
            }
            String count = c.getString(R.string.ow_named_count, f.label, n);
            if (!large(c)) f.label(count);
            boolean narrow = narrow(c, id);
            for (int i = 0; i < l.length(); i++) f.row(new Face.Row(item(l, i).optString("t"), "", narrow ? "" : day(c, item(l, i).optLong("at")), 0, null));
            return showPad(c, speakRows(f, count), id, true, R.string.ow_show_titles, R.string.ow_hide_titles);
        }
        @Override protected Face sample(Context c) {
            Face f = plain(c, R.string.ow_needs, R.drawable.ow_gate, "needs");
            long at = System.currentTimeMillis();
            String[] t = c.getResources().getStringArray(R.array.ow_sample_needs);
            for (int i = 0; i < t.length; i++) f.row(new Face.Row(t[i], "", day(c, at + (2 + 3L * i) * 86400000L), 0, null));
            f.label(c.getString(R.string.ow_named_count, c.getString(R.string.ow_needs), t.length));
            return showPad(c, f, 0, true, R.string.ow_show_titles, R.string.ow_hide_titles);
        }
    }

    /** The day's plan, in the planner's own slots. */
    public static final class Plan extends Base {
        private static int glyph(String kind) {
            switch (kind) {
                case "gate": return R.drawable.ow_gate;
                case "brief": return R.drawable.ow_brief;
                case "review": return R.drawable.ow_review;
                case "send": return R.drawable.ow_send;
                default: return R.drawable.ow_work;
            }
        }
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "plan");
            JSONArray l = list(s, "list");
            int n = s.optInt("n");
            WidgetFacts.View v = WidgetFacts.view(all.optBoolean("own"), n, shown(c, id));
            if (v == WidgetFacts.View.NOT_SET_UP) return setUp(c, R.string.ow_plan, R.drawable.ow_work);
            long at = WidgetFacts.noon(s.optString("day"), TimeZone.getDefault());
            Face f = plain(c, R.string.ow_plan, R.drawable.ow_work, "today").label(large(c) ? day(c, at) : date(c, "EEEdMMM", at))
                .asOf(day(c, at).equals(day(c, all.optLong("at"))) ? time(c, all.optLong("at")) : asOf(c, all));
            if (v == WidgetFacts.View.EMPTY) return f.title(c.getString(R.string.ow_nothing)).body(c.getString(R.string.ow_plan_none));
            double used = s.optDouble("used", 0), cap = s.optDouble("cap", 0);
            String of = c.getString(R.string.ow_of, WidgetFacts.slots(used), WidgetFacts.slots(cap)), slots = c.getString(R.string.ow_slots, of);
            if (v == WidgetFacts.View.HIDDEN) {
                f.title(c.getString(R.string.ow_to_do, n)).progress(WidgetFacts.taken(used, cap)).row(new Face.Row(c.getString(R.string.ow_slots_name), "", of, 0, null))
                    .says(f.label + ". " + f.title + ". " + slots);
                return showPad(c, f, id, false, R.string.ow_show_titles, R.string.ow_hide_titles);
            }
            if (!large(c)) f.label(c.getString(R.string.ow_n_on_day, n, day(c, at)));
            boolean narrow = narrow(c, id);
            for (int i = 0; i < l.length(); i++) f.row(new Face.Row(item(l, i).optString("t"), "", narrow ? "" : day(c, item(l, i).optLong("at")), narrow ? 0 : glyph(item(l, i).optString("k")), null));
            return showPad(c, speakRows(f, c.getString(R.string.ow_n_on_day, n, day(c, at)) + ". " + slots), id, true, R.string.ow_show_titles, R.string.ow_hide_titles);
        }
        @Override protected Face sample(Context c) {
            String[] t = c.getResources().getStringArray(R.array.ow_sample_plan);
            int[] g = { R.drawable.ow_work, R.drawable.ow_gate, R.drawable.ow_work, R.drawable.ow_send };
            Face f = plain(c, R.string.ow_plan, R.drawable.ow_work, "today").label(c.getString(R.string.ow_n_on_day, t.length, day(c, System.currentTimeMillis())));
            for (int i = 0; i < t.length; i++) f.row(new Face.Row(t[i], "", "", g[i % g.length], null));
            return showPad(c, f, 0, true, R.string.ow_show_titles, R.string.ow_hide_titles);
        }
    }

    /** The next dated thing, and the ones after it. */
    public static final class Dates extends Base {
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "dates");
            if (!all.optBoolean("own")) return setUp(c, R.string.ow_dates, R.drawable.ow_day);
            JSONArray l = list(s, "list");
            long[] at = new long[l.length()];
            for (int i = 0; i < at.length; i++) at[i] = item(l, i).optLong("at");
            int next = WidgetFacts.next(at, System.currentTimeMillis()), n = next < 0 ? 0 : s.optInt("n") - next;
            if (next < 0 && s.optInt("n") > at.length) return trouble(c);                  // more were ahead than the summary holds
            Face f = plain(c, R.string.ow_dates, R.drawable.ow_day, "time").asOf(asOf(c, all));
            if (next < 0) return f.title(c.getString(R.string.ow_none)).body(c.getString(R.string.ow_dates_none));
            if (!shown(c, id)) {
                int open = item(l, next).optInt("open");
                f.title(day(c, at[next]))
                    .row(new Face.Row(large(c) ? time(c, at[next]) : c.getString(R.string.ow_day_time, date(c, "EEE", at[next]), time(c, at[next])), "", "", 0, null))
                    .row(new Face.Row(open > 0 ? c.getString(R.string.ow_still_open, open) : c.getString(R.string.ow_ready), "", "", 0, null));
                speakRows(f, f.label + ". " + f.title);
                return showPad(c, f, id, false, R.string.ow_show_titles, R.string.ow_hide_titles);
            }
            if (narrow(c, id)) return showPad(c, f.title(item(l, next).optString("t")).body(day(c, at[next])), id, true, R.string.ow_show_titles, R.string.ow_hide_titles);
            f.label(c.getString(R.string.ow_named_count, c.getString(R.string.ow_dates_ahead), n));
            for (int i = next; i < at.length; i++) f.row(new Face.Row(item(l, i).optString("t"), "", day(c, at[i]), item(l, i).optInt("open") > 0 ? R.drawable.ow_brief : R.drawable.ow_work, null));
            return showPad(c, speakRows(f, f.label), id, true, R.string.ow_show_titles, R.string.ow_hide_titles);
        }
        @Override protected Face sample(Context c) {
            String[] t = c.getResources().getStringArray(R.array.ow_sample_dates);
            Face f = plain(c, R.string.ow_dates, R.drawable.ow_day, "time").label(c.getString(R.string.ow_named_count, c.getString(R.string.ow_dates_ahead), t.length));
            for (int i = 0; i < t.length; i++) f.row(new Face.Row(t[i], "", day(c, System.currentTimeMillis() + (4 + 9L * i) * 86400000L), i == 0 ? R.drawable.ow_work : R.drawable.ow_brief, null));
            return showPad(c, f, 0, true, R.string.ow_show_titles, R.string.ow_hide_titles);
        }
    }

    /** The board in counts. */
    public static final class Board extends Base {
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "board");
            if (!all.optBoolean("own")) return setUp(c, R.string.ow_board, R.drawable.ow_board);
            return counts(c, s.optInt("doing"), s.optInt("review"), s.optInt("ready"), s.optInt("backlog")).asOf(asOf(c, all));
        }
        @Override protected Face sample(Context c) { return counts(c, 3, 1, 5, 9); }

        private Face counts(Context c, int doing, int review, int ready, int backlog) {
            Face f = plain(c, R.string.ow_board, R.drawable.ow_board, "board");
            int n = doing + review + ready + backlog;
            if (n == 0) return f.title(c.getString(R.string.ow_nothing)).body(c.getString(R.string.ow_board_none));
            boolean big = large(c);
            f.title(c.getString(R.string.ow_open, n));
            row(f, c, big ? R.string.ow_doing_short : R.string.ow_doing, doing);
            row(f, c, big ? R.string.ow_review_short : R.string.ow_review, review);
            row(f, c, R.string.ow_ready_column, ready);
            row(f, c, R.string.ow_backlog, backlog);
            return speakRows(f, f.label + ". " + f.title);
        }
        private static void row(Face f, Context c, int name, int n) { f.row(new Face.Row(c.getString(name), "", String.valueOf(n), 0, null)); }
    }

    /** The day's focus blocks round a 24 hour ring, and a way to start one. */
    public static final class Focus extends Base {
        @Override protected Face face(Context c, int id) {
            JSONArray l = list(read(c), "focus");
            long[] at = new long[l.length()];
            int[] min = new int[at.length];
            for (int i = 0; i < at.length; i++) { at[i] = item(l, i).optLong("at"); min[i] = item(l, i).optInt("min"); }
            return blocks(c, WidgetFacts.blocksOn(at, min, System.currentTimeMillis(), TimeZone.getDefault()));
        }
        @Override protected Face sample(Context c) { return blocks(c, new float[] { 9.2f, 50, 11, 50, 15.5f, 35 }); }

        private Face blocks(Context c, float[] b) {
            String day = day(c, System.currentTimeMillis());
            Face f = plain(c, R.string.ow_focus, R.drawable.ow_dial, "focus").label(large(c) ? day : c.getString(R.string.ow_named_day, c.getString(R.string.ow_focus), day)).art(new WidgetArt.Dial(c, b));
            if (b.length == 0) f.title(c.getString(R.string.ow_none)).body(c.getString(R.string.ow_focus_none));
            else f.title(WidgetFacts.length(WidgetFacts.minutes(b))).body(c.getResources().getQuantityString(R.plurals.ow_blocks, b.length / 2, b.length / 2));
            return f.says(c.getString(R.string.ow_named_day, c.getString(R.string.ow_focus), day) + ". " + f.title + ". " + f.body)
                .pad(new Face.Pad(R.drawable.ow_play, c.getString(R.string.ow_start), true, open(c, "start")));
        }
    }

    /** Your projects as a sky without names. */
    public static final class Sky extends Base {
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "sky");
            if (!all.optBoolean("own")) return setUp(c, R.string.ow_sky, R.drawable.ow_sky);
            JSONArray l = list(s, "list");
            if (l.length() == 0) return plain(c, R.string.ow_sky, R.drawable.ow_sky, "sky").title(c.getString(R.string.ow_empty)).body(c.getString(R.string.ow_sky_none)).asOf(asOf(c, all));
            int[] group = new int[l.length()], open = new int[l.length()];
            boolean[] moving = new boolean[l.length()];
            for (int i = 0; i < group.length; i++) { group[i] = Math.max(0, item(l, i).optInt("g")); open[i] = Math.max(0, item(l, i).optInt("n")); moving[i] = item(l, i).optBoolean("on"); }
            return sky(c, s.optInt("n"), s.optInt("open"), group, open, moving).asOf(asOf(c, all));
        }
        @Override protected Face sample(Context c) {
            return sky(c, 8, 26, new int[] { 0, 0, 1, 1, 1, 2, 2, 2 }, new int[] { 7, 2, 5, 1, 3, 6, 0, 2 }, new boolean[] { true, false, true, false, false, true, false, false });
        }
        private Face sky(Context c, int projects, int openTasks, int[] group, int[] open, boolean[] moving) {
            int on = 0;
            for (boolean m : moving) if (m) on++;
            String n = c.getResources().getQuantityString(R.plurals.ow_projects, projects, projects), o = c.getString(R.string.ow_open, openTasks);
            return plain(c, R.string.ow_sky, R.drawable.ow_sky, "sky").title(o).body(n)
                .says(c.getString(R.string.ow_sky) + ". " + n + ", " + o + ". " + c.getResources().getQuantityString(R.plurals.ow_moving, on, on))
                .fill(new WidgetArt.Sky(c, group, open, moving, new String[] { n, o }));
        }
    }

    /** Names for the measures, short enough for the smallest widget, with the unit in the name. 0 for one this app doesn't know. */
    private static int measure(String key) {
        switch (key) {
            case "steps": return R.string.ow_m_steps;
            case "energy_kcal": return R.string.ow_m_energy;
            case "distance_m": return R.string.ow_m_distance;
            case "sitting_min": return R.string.ow_m_sitting;
            case "sleep_min": return R.string.ow_m_sleep;
            case "hr_rest": return R.string.ow_m_heart;
            case "floors": return R.string.ow_m_floors;
            case "active_min": return R.string.ow_m_active;
            default: return 0;
        }
    }

    /** The measures of one day, the ones you chose in Settings. */
    public static final class Measures extends Base {
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "measures");
            JSONArray l = list(s, "list");
            Face f = plain(c, R.string.ow_measures, R.drawable.ow_measure, "measures").asOf(asOf(c, all));
            if (l.length() == 0) return f.title(c.getString(R.string.ow_none)).body(c.getString(R.string.ow_measures_none));
            String day = day(c, WidgetFacts.noon(s.optString("day"), TimeZone.getDefault()));
            if (!shown(c, id)) {
                f.label(day).title(c.getString(R.string.ow_hidden)).body(c.getResources().getQuantityString(R.plurals.ow_measures_kept, l.length(), l.length()));
                return showPad(c, f, id, false, R.string.ow_show_figures, R.string.ow_hide_figures);
            }
            for (int i = 0; i < l.length(); i++) row(c, f, item(l, i).optString("k"), item(l, i).optString("v"));
            speakRows(f.label(day), day);
            if (!f.rows.isEmpty() && (low(c, id) || (narrow(c, id) && large(c)))) {                // room for the first alone
                Face.Row r = f.rows.get(0);
                f.rows.clear();
                if (low(c, id)) f.title(c.getString(R.string.ow_name_figure, r.title, r.trail));
                else f.label(r.title).title(r.trail).body(day);
            }
            return showPad(c, f, id, true, R.string.ow_show_figures, R.string.ow_hide_figures);
        }
        @Override protected Face sample(Context c) {
            Face f = plain(c, R.string.ow_measures, R.drawable.ow_measure, "measures").label(day(c, System.currentTimeMillis()));
            row(c, f, "steps", "6,240");
            row(c, f, "sitting_min", "5h 10m");
            row(c, f, "sleep_min", "7h 20m");
            return showPad(c, f, 0, true, R.string.ow_show_figures, R.string.ow_hide_figures);
        }
        private static void row(Context c, Face f, String key, String text) {
            int name = measure(key);
            if (name != 0 && !text.isEmpty()) f.row(new Face.Row(c.getString(name), "", text, 0, null));
        }
    }

    /** Fourteen days of the first of them. */
    public static final class Fortnight extends Base {
        @Override protected Face face(Context c, int id) {
            JSONObject all = read(c), s = part(all, "fortnight");
            int name = measure(s.optString("k"));
            JSONArray l = list(s, "days");
            Face f = plain(c, R.string.ow_fortnight, R.drawable.ow_measure, "measures");
            if (name == 0 || l.length() != 14) return f.title(c.getString(R.string.ow_none)).body(c.getString(R.string.ow_measures_none));
            long to = WidgetFacts.noon(s.optString("to"), TimeZone.getDefault()), at = WidgetFacts.noon(s.optString("day"), TimeZone.getDefault());
            if (!shown(c, id)) {
                f.title(c.getString(R.string.ow_hidden)).body(c.getString(R.string.ow_name_until, c.getString(name), day(c, to)));
                return showPad(c, f, id, false, R.string.ow_show_figures, R.string.ow_hide_figures);
            }
            double[] days = new double[14];
            for (int i = 0; i < 14; i++) days[i] = l.optDouble(i, -1);
            String src = s.optString("src");
            return figure(c, id, name, day(c, at), s.optString("v"), src.isEmpty() ? "" : src.equals("orrery") ? c.getString(R.string.ow_counted_here) : c.getString(R.string.ow_from, src), days);
        }
        @Override protected Face sample(Context c) {
            return figure(c, 0, R.string.ow_m_steps, day(c, System.currentTimeMillis()), "6,240", "", new double[] { 4100, 7200, 6600, 2300, -1, 9100, 8300, 5200, 6100, 3900, 7700, 8800, 4600, 6240 });
        }
        private Face figure(Context c, int id, int name, String day, String text, String from, double[] days) {
            String n = c.getString(name), both = c.getString(R.string.ow_named_day, n, day);
            Face f = plain(c, R.string.ow_fortnight, R.drawable.ow_measure, "measures").label(large(c) || both.length() > 14 ? n : both).title(text).body(from)
                .art(new WidgetArt.Fortnight(c, days)).says(both + ". " + text + (from.isEmpty() ? "" : ". " + from));
            return showPad(c, f, id, true, R.string.ow_show_figures, R.string.ow_hide_figures);
        }
    }

    /** Ways in: a task, a date, a note. */
    public static final class Add extends Base {
        @Override protected Face face(Context c, int id) {
            return plain(c, R.string.app_name, R.drawable.ow_plus, "task").title(c.getString(R.string.ow_new_task))
                .pad(new Face.Pad(R.drawable.ow_plus, c.getString(R.string.ow_task), true, open(c, "task")))
                .pad(new Face.Pad(R.drawable.ow_day, c.getString(R.string.ow_date), open(c, "date")))
                .pad(new Face.Pad(R.drawable.ow_note, c.getString(R.string.ow_note), open(c, "note")));
        }
        @Override protected Face sample(Context c) { return face(c, 0); }
    }
}
