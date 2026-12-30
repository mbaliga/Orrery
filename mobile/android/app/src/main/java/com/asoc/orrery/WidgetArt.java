package com.asoc.orrery;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import com.asystemofcells.widgetkit.Art;

/** The three drawings. Every mark is something counted: a block of focus, a day's measure, a project. */
final class WidgetArt {

    private WidgetArt() { }

    private abstract static class Drawn implements Art {
        final Context c;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        int ink, quiet, rail, accent, ground;

        Drawn(Context c) { this.c = c; }

        /** The kit's own colours, for light or for dark whatever the phone shows now. */
        final void colours(boolean night) {
            Configuration k = new Configuration(c.getResources().getConfiguration());
            k.uiMode = (k.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | (night ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
            Context n = c.createConfigurationContext(k);
            ink = n.getColor(com.asystemofcells.widgetkit.R.color.wk_ink);
            quiet = n.getColor(com.asystemofcells.widgetkit.R.color.wk_ink_2);
            rail = n.getColor(com.asystemofcells.widgetkit.R.color.wk_rail);
            accent = n.getColor(com.asystemofcells.widgetkit.R.color.wk_accent);
            ground = n.getColor(com.asystemofcells.widgetkit.R.color.wk_ground);
        }

        final void stroke(int colour, float width) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(width); p.setColor(colour); }
        final void fill(int colour) { p.setStyle(Paint.Style.FILL); p.setColor(colour); }
    }

    /** The day as a ring of 24 hours, midnight at the top; each focus block lies where it was. */
    static final class Dial extends Drawn {
        private final float[] blocks;

        Dial(Context c, float[] blocks) { super(c); this.blocks = blocks; }

        @Override public void draw(Canvas g, int w, int h, float dp, boolean night) {
            colours(night);
            float r = Math.min(w, h) / 2f - 7 * dp, x = w / 2f, y = h / 2f;
            RectF ring = new RectF(x - r, y - r, x + r, y + r);
            stroke(rail, 9 * dp);
            g.drawCircle(x, y, r, p);
            stroke(accent, 9 * dp);
            // never thinner than a mark that can be seen
            for (int i = 0; i + 1 < blocks.length; i += 2) g.drawArc(ring, blocks[i] * 15 - 90, Math.max(4, blocks[i + 1] / 4), false, p);
            fill(quiet);
            float in = r - 11 * dp;
            for (int i = 0; i < 4; i++) g.drawCircle(x + (float) Math.sin(i * Math.PI / 2) * in, y - (float) Math.cos(i * Math.PI / 2) * in, (i == 0 ? 2.2f : 1.3f) * dp, p);
        }
    }

    /** Fourteen days, a disc each, larger for more; a small ring where nothing was measured. The last day is the accent. */
    static final class Fortnight extends Drawn {
        private final double[] days;

        Fortnight(Context c, double[] days) { super(c); this.days = days; }

        @Override public float aspect() { return .67f; }

        @Override public void draw(Canvas g, int w, int h, float dp, boolean night) {
            colours(night);
            boolean tall = h > w;                                             // two weeks side by side, or one above the other
            int cols = tall ? 2 : 7, rows = tall ? 7 : 2;
            float cell = Math.min(w / (float) cols, h / (float) rows), left = (w - cell * cols) / 2, top = (h - cell * rows) / 2, most = cell / 2 - 1.5f * dp;
            double max = 0;
            for (double d : days) max = Math.max(max, d);
            for (int i = 0; i < days.length && i < 14; i++) {
                float x = left + cell * ((tall ? i / 7 : i % 7) + .5f), y = top + cell * ((tall ? i % 7 : i / 7) + .5f);
                if (days[i] < 0 || max <= 0) { stroke(quiet, 1.2f * dp); g.drawCircle(x, y, 2 * dp, p); continue; }
                fill(i == days.length - 1 ? accent : ink);
                g.drawCircle(x, y, Math.max(1.5f * dp, most * (float) Math.sqrt(days[i] / max)), p);
            }
        }
    }

    /** Projects round one centre: an orbit is a group, a larger body has more open, a solid one has work in progress. */
    static final class Sky extends Drawn {
        private final int[] group, open;
        private final boolean[] moving;
        private final String[] words;

        Sky(Context c, int[] group, int[] open, boolean[] moving, String[] words) { super(c); this.group = group; this.open = open; this.moving = moving; this.words = words; }

        @Override public void draw(Canvas g, int w, int h, float dp, boolean night) {
            colours(night);
            fill(ground);
            g.drawRect(0, 0, w, h, p);
            // the words first, at the reader's own text size, so the sky takes the room that is left; a very small one has none
            float edge = 16 * dp, top = edge, bottom = h - edge;
            if (h < 90 * dp) { edge = 2 * dp; top = edge; bottom = h - edge; }
            else {
                String[] lines = w < 170 * dp ? words : new String[] { words[0] + ", " + words[1] };
                float size = 13 * dp * Math.min(1.6f, c.getResources().getConfiguration().fontScale), wide = 0;
                p.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
                p.setTextSize(size);
                for (String l : lines) wide = Math.max(wide, p.measureText(l));
                if (wide > w - 2 * edge) { size *= (w - 2 * edge) / wide; p.setTextSize(size); }
                fill(quiet);
                // a launcher crops a tall drawing a little at both ends
                if (h > w) { top = 24 * dp; bottom = h - top; }
                for (int i = 0; i < lines.length; i++) g.drawText(lines[i], (w - p.measureText(lines[i])) / 2, bottom - (lines.length - 1 - i) * size * 1.35f, p);
                bottom -= lines.length * size * 1.35f + 4 * dp;
            }

            int rings = 1, max = 1;
            for (int i = 0; i < group.length; i++) { rings = Math.max(rings, Math.min(5, group[i] + 1)); max = Math.max(max, open[i]); }
            float side = h < 90 * dp ? 2 * dp : w < 170 * dp ? 9 * dp : 16 * dp, big = Math.min(11 * dp, Math.min(w - 2 * side, bottom - top) / (Math.max(2, rings) * 4 + 2f));
            float x = w / 2f, y = (top + bottom) / 2, rx = w / 2f - side - big, ry = (bottom - top) / 2 - big, small = Math.min(3.5f * dp, big * .55f);
            if (ry > rx * 1.4f) ry = rx * 1.4f;
            stroke(rail, 1.2f * dp);
            for (int r = 1; r <= rings; r++) { float k = reach(r, rings); g.drawOval(new RectF(x - rx * k, y - ry * k, x + rx * k, y + ry * k), p); }
            fill(accent);
            g.drawCircle(x, y, Math.min(8 * dp, big), p);
            int[] on = new int[rings + 1], seen = new int[rings + 1];
            for (int v : group) on[v % rings + 1]++;
            for (int i = 0; i < group.length; i++) {
                int r = group[i] % rings + 1;
                double a = (seen[r]++ / (double) on[r]) * 2 * Math.PI + r * 2.4;         // evenly round their orbit, each orbit turned
                float k = reach(r, rings), bx = x + rx * k * (float) Math.cos(a), by = y + ry * k * (float) Math.sin(a);
                float size2 = open[i] == 0 ? small * .6f : small + (big - small) * (float) Math.sqrt(open[i] / (double) max);
                fill(ground);
                g.drawCircle(bx, by, size2 + 2 * dp, p);
                if (moving[i]) { fill(ink); g.drawCircle(bx, by, size2, p); }
                else { stroke(ink, 1.6f * dp); g.drawCircle(bx, by, Math.max(1.4f * dp, size2 - .8f * dp), p); }
            }
        }

        private static float reach(int ring, int rings) { return rings == 1 ? .8f : .4f + .6f * (ring - 1) / (rings - 1); }
    }
}
