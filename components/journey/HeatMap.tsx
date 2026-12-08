import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { colors } from '@/constants/colors';
import { HeatCalendar, HeatDay, MAX_HEAT_LEVEL, describeHeatCalendar } from '@/lib/journey';

/**
 * Cell geometry is fixed rather than measured.
 *
 * Twelve columns at this size come to roughly 200pt, which clears the narrowest
 * iPhone once the screen's 24pt gutters and the weekday column are taken off,
 * so there is nothing to gain from a layout pass that would make the grid
 * redraw as the view settles.
 */
const CELL = 13;
const GAP = 3;
const LABEL_COLUMN = 18;
const ROWS = 7;

/** Weekday markers, Monday first. Only alternate rows are labelled. */
const WEEKDAY_LABELS = ['M', '', 'W', '', 'F', '', 'S'];

/**
 * How filled a cell looks at each intensity step.
 *
 * One accent colour at rising opacity, because the palette has a single brand
 * colour and inventing shades would mean adding colours the design system does
 * not have. Level 0 is not in here at all: an empty day is drawn in the border
 * colour, which reads as the absence of activity rather than a little of it.
 */
const LEVEL_OPACITY = [0.34, 0.56, 0.78, 1];

function fillFor(day: HeatDay): string {
  return day.level === 0 ? colors.borderSubtle : colors.accent.primary;
}

function opacityFor(day: HeatDay): number {
  return day.level === 0 ? 1 : LEVEL_OPACITY[day.level - 1];
}

interface HeatMapProps {
  calendar: HeatCalendar;
}

/**
 * A contribution-graph of the last twelve weeks of prayer.
 *
 * A day with no prayers is drawn at the same size as every other day, in the
 * empty colour: the grid can show a quiet stretch honestly because intensity
 * carries the value, and nothing about a cell's size implies activity.
 */
export function HeatMap({ calendar }: HeatMapProps) {
  const gridWidth = calendar.weekCount * (CELL + GAP) - GAP;
  const gridHeight = ROWS * (CELL + GAP) - GAP;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>LAST {calendar.weekCount} WEEKS</Text>
        <Text style={styles.headerValue}>
          {calendar.activeDays} {calendar.activeDays === 1 ? 'day' : 'days'} prayed
        </Text>
      </View>

      {/* One label per month boundary, sitting over the week it starts in. */}
      <View style={[styles.monthRow, { marginLeft: LABEL_COLUMN, width: gridWidth }]}>
        {calendar.monthLabels.map((entry) => (
          <Text
            key={`${entry.label}-${entry.weekIndex}`}
            style={[styles.monthLabel, { left: entry.weekIndex * (CELL + GAP) }]}
          >
            {entry.label}
          </Text>
        ))}
      </View>

      <View
        style={styles.gridRow}
        accessible
        accessibilityRole="image"
        accessibilityLabel={describeHeatCalendar(calendar)}
      >
        <View style={[styles.weekdayColumn, { width: LABEL_COLUMN, height: gridHeight }]}>
          {WEEKDAY_LABELS.map((label, index) => (
            <Text key={`weekday-${index}`} style={[styles.weekdayLabel, { height: CELL + GAP }]}>
              {label}
            </Text>
          ))}
        </View>

        <Svg width={gridWidth} height={gridHeight}>
          {calendar.weeks.map((week, weekIndex) =>
            week.map((day, dayIndex) =>
              // A day that has not happened yet is not drawn at all. An empty
              // square there would read as a day the user failed to pray.
              day.future ? null : (
                <Rect
                  key={day.key}
                  testID={`heat-day-${day.key}`}
                  x={weekIndex * (CELL + GAP)}
                  y={dayIndex * (CELL + GAP)}
                  width={CELL}
                  height={CELL}
                  rx={3}
                  fill={fillFor(day)}
                  fillOpacity={opacityFor(day)}
                  stroke={day.isToday ? colors.text.secondary : undefined}
                  strokeWidth={day.isToday ? 1.5 : 0}
                />
              )
            )
          )}
        </Svg>
      </View>

      <View style={styles.legend}>
        <Text style={styles.legendLabel}>None</Text>
        <View style={[styles.legendSwatch, { backgroundColor: colors.borderSubtle }]} />
        {Array.from({ length: MAX_HEAT_LEVEL }, (_, index) => (
          <View
            key={`legend-${index}`}
            style={[
              styles.legendSwatch,
              { backgroundColor: colors.accent.primary, opacity: LEVEL_OPACITY[index] },
            ]}
          />
        ))}
        <Text style={styles.legendLabel}>{MAX_HEAT_LEVEL}+ prayers</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 14,
  },
  headerLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: colors.text.tertiary,
  },
  headerValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text.primary,
  },
  monthRow: {
    height: 14,
  },
  monthLabel: {
    position: 'absolute',
    fontSize: 10,
    color: colors.text.tertiary,
  },
  gridRow: {
    flexDirection: 'row',
  },
  weekdayColumn: {
    justifyContent: 'space-between',
  },
  weekdayLabel: {
    fontSize: 9,
    lineHeight: CELL,
    color: colors.text.tertiary,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 14,
  },
  legendLabel: {
    fontSize: 10,
    color: colors.text.tertiary,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
});
