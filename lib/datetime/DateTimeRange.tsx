import { computed, ref, watchEffect } from 'vue';
import { DateTimeBaseProps, datetimeBaseProps } from './DateTime';
import TimeRange, { TimeRangeProps, timeRangeProps } from '../time/TimeRange';
import CalendarRange, { CalendarRangeProps, calendarRangeProps } from '../calendar/CalendarRange';
import { usePrefixClass } from '../context';
import { pick } from '../util/base';
import { assignTime, isValidDate, isValidDates, isValidRangeDate, startOfDay } from '../util/date';
import { withDefault, defineVueComponent } from '../vueUtil';
import { useTimePanelVisible } from './useTimePanelVisible';
import PeriodFields, { PeriodFieldsConfig } from './PeriodFields';

export interface PeriodFieldsProps {
  periodFields?: PeriodFieldsConfig;
  periodFieldsErrors?: Array<string | null>;
  periodFieldsFormatDate?: (date: Date) => string;
}

export type DateTimeRangeProps = DateTimeBaseProps &
  TimeRangeProps &
  CalendarRangeProps &
  PeriodFieldsProps;

function DateTimeRange(originalProps: DateTimeRangeProps) {
  const props = withDefault(originalProps, {
    defaultValue: startOfDay(new Date()),
    disabledTime: () => false,
  });

  const currentValue = ref(props.value);

  watchEffect(() => {
    currentValue.value = props.value;
  });

  const { openTimePanel, closeTimePanel, timeVisible } = useTimePanelVisible(props);

  // the calendar only marks days, so an end time before the start on the same day must not reset it
  const calendarValue = computed(() =>
    props.periodFields && isValidDates(currentValue.value)
      ? currentValue.value.map((d) => startOfDay(d))
      : currentValue.value
  );

  // a time counts as user-edited only while the value still holds that exact edit (a shortcut replaces it)
  const editedTimes: Array<number | null> = [null, null];

  const applyPeriodTimes = (dates: Date[]) => {
    const now = new Date();
    return dates.map((date, i) => {
      const result = new Date(date);
      const previous = props.value?.[i];
      if (isValidDate(previous) && editedTimes[i] === previous.getTime()) {
        result.setHours(previous.getHours(), previous.getMinutes(), 0, 0);
        editedTimes[i] = result.getTime();
      } else if (i === 0) {
        result.setHours(0, 0, 0, 0);
      } else {
        result.setHours(23, 59, 0, 0);
        if (!props.periodFields?.allowFuture && result > now) {
          result.setTime(now.setSeconds(0, 0));
        }
      }
      return result;
    });
  };

  const handlePeriodTimeChange = (index: 0 | 1, hours: number, minutes: number) => {
    const datetimes = (props.value as Date[]).map((d) => new Date(d));
    datetimes[index].setHours(hours, minutes, 0, 0);
    editedTimes[index] = datetimes[index].getTime();
    props['onUpdate:value']?.(datetimes, 'time-range');
  };

  const handleSelect = (dates: Date[], type: string) => {
    if (props.periodFields) {
      props['onUpdate:value']?.(applyPeriodTimes(dates), type);
      return;
    }
    if (type === 'date') {
      openTimePanel();
    }
    const defaultValues = Array.isArray(props.defaultValue)
      ? props.defaultValue
      : [props.defaultValue, props.defaultValue];
    let datetimes = dates.map((date, i) => {
      const time = isValidRangeDate(props.value) ? props.value[i] : defaultValues[i];
      return assignTime(date, time);
    });
    if (datetimes[1].getTime() < datetimes[0].getTime()) {
      datetimes = [datetimes[0], datetimes[0]];
    }
    if (datetimes.some(props.disabledTime)) {
      datetimes = dates.map((date, i) => assignTime(date, defaultValues[i]));
      if (datetimes.some(props.disabledTime)) {
        currentValue.value = datetimes;
        return;
      }
    }
    props['onUpdate:value']?.(datetimes, type);
  };

  return () => {
    const prefixClass = usePrefixClass();

    const calendarProp = {
      ...pick(props, calendarRangeProps),
      type: 'date' as const,
      value: calendarValue.value,
      anchorEndCalendar: !!props.periodFields,
      ['onUpdate:value']: handleSelect,
    };
    const timeProps = {
      ...pick(props, timeRangeProps),
      showTimeHeader: true,
      value: currentValue.value,
      ['onUpdate:value']: props['onUpdate:value'],
      onClickTitle: closeTimePanel,
    };

    return (
      <div
        class={[`${prefixClass}-date-time-range`, props.periodFields ? 'with-period-fields' : '']}
      >
        <CalendarRange {...calendarProp} />
        {props.periodFields
          ? isValidDates(props.value) &&
            props.value.length === 2 && (
              <PeriodFields
                value={props.value}
                startLabel={props.periodFields.startLabel || 'Start'}
                endLabel={props.periodFields.endLabel || 'End'}
                errors={props.periodFieldsErrors || [null, null]}
                formatDate={props.periodFieldsFormatDate}
                onTimeChange={handlePeriodTimeChange}
              />
            )
          : timeVisible.value && <TimeRange {...timeProps} />}
      </div>
    );
  };
}

export const datetimeRangeProps = [
  ...datetimeBaseProps,
  ...timeRangeProps,
  ...calendarRangeProps,
  'periodFields',
  'periodFieldsErrors',
  'periodFieldsFormatDate',
];

export default defineVueComponent(DateTimeRange, datetimeRangeProps);
