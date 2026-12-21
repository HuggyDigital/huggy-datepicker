import { parse, format, getWeek } from 'date-format-parse';
import { DeepPartial } from 'utility-types';
import { computed, toRef, ref, h, onMounted, watchEffect, SetupContext, StyleValue } from 'vue';
import { provideGetWeek, provideLocale, providePrefixClass } from './context';
import Popup from './Popup';
import PickerInput, { PickerInputBaseProps, pickerInputBaseProps } from './PickerInput';
import { isPlainObject, pick } from './util/base';
import {
  ClassValue,
  DateValue,
  Formatter,
  Locale,
  PickerType,
  TimeLabels,
  Valuetype,
} from './type';
import { isValidDate, isValidDates, isValidRangeDate, startOfDay } from './util/date';
import { defineVueComponent, keys, withDefault } from './vueUtil';
import TimeRange from './time/TimeRange';
import DateTimeRange from './datetime/DateTimeRange';
import CalendarRange from './calendar/CalendarRange';
import TimePanel from './time/TimePanel';
import DateTime from './datetime/DateTime';
import Calendar from './calendar/Calendar';
import { PeriodFieldsConfig } from './datetime/PeriodFields';

export interface RangeValidationConfig {
  days?: number;
  validate?: (range: [Date, Date]) => boolean;
  text: string;
}

export interface PickerBaseProps {
  type?: PickerType;
  format?: string;
  value?: DateValue;
  valueType?: Valuetype;
  formatter?: Formatter;
  lang?: string | DeepPartial<Locale>;
  prefixClass?: string;
  appendToBody?: boolean;
  open?: boolean;
  popupClass?: ClassValue | any;
  popupStyle?: StyleValue;
  confirm?: boolean;
  confirmText?: string;
  inline?: boolean;
  cancel?: boolean;
  cancelText?: string;
  shortcuts?: Array<{ text: string; onClick: () => Date | Date[]; duration?: number }> | any;
  isCustomSelected?: boolean;
  shortcutsCalendarAlwaysOpen?: boolean;
  columnCalendar?: boolean;
  titleFormat?: string;
  maxDaysRange?: RangeValidationConfig[] | RangeValidationConfig;
  infoFixedText?: string;
  periodFields?: PeriodFieldsConfig;
  timeLabels?: TimeLabels;
  disabledDate?: (v: Date) => boolean;
  disabledTime?: (v: Date) => boolean;
  onClose?: () => void;
  onOpen?: () => void;
  onConfirm?: (v: any) => void;
  onChange?: (v: any, type?: string) => void;
  ['onUpdate:open']?: (open: boolean) => void;
  ['onUpdate:value']?: (v: any) => void;
}

export type PickerProps = PickerBaseProps & PickerInputBaseProps;

export interface SlotProps {
  value: any;
  ['onUpdate:value']: (value: any, type: string) => void;
  emit: (value: any, type?: string, close?: boolean) => void;
}

function Picker(originalProps: PickerProps, { slots }: SetupContext) {
  const props = withDefault(originalProps, {
    prefixClass: 'mx',
    valueType: 'date',
    format: 'YYYY-MM-DD',
    type: 'date' as PickerType,
    disabledDate: () => false,
    disabledTime: () => false,
    confirmText: 'OK',
    cancelText: 'Cancel',
    shortcuts: [],
  });

  providePrefixClass(props.prefixClass);
  provideGetWeek(props.formatter?.getWeek || getWeek);
  const locale = provideLocale(toRef(originalProps, 'lang'));

  const container = ref<HTMLDivElement>();

  const getContainer = () => container.value;

  const defaultOpen = ref(false);
  const customShortcutInserted = ref(false);
  const currentShortcut = ref(null);
  const isCustom = ref(true);
  const maxLimitReached = ref(false);
  const currentWarningTexts = ref<string[]>([]);

  onMounted(() => {
    currentValue.value = innerValue.value;
    const selected = shortcutSelectedIndex();

    if (selected !== -1) {
      currentShortcut.value = selected;
      const s = shortcutsComputed.value;
      const isCustomSelected = selected === s.length - 1 && s[selected].custom;

      isCustom.value = isCustomSelected || props.isCustomSelected;
    }
  });

  const shortcutsComputed = computed(() => {
    const isArray = Array.isArray(props.shortcuts);
    const shortcuts = isArray ? props.shortcuts : props.shortcuts.items;

    if (shortcuts.length > 0) {
      customShortcutInserted.value = shortcuts[shortcuts.length - 1].custom;
    }

    if (!customShortcutInserted.value && !isArray && props.shortcuts?.customShortcut) {
      shortcuts.push({
        text: props.shortcuts.customShortcutText ? props.shortcuts.customShortcutText : 'Custom',
        onClick() {},
        custom: true,
        selected: currentShortcut.value === null,
      });

      customShortcutInserted.value = true;
    }

    return shortcuts;
  });

  const hasShortcutCustomCalendar = computed(() => {
    if (shortcutsComputed.value.length > 0 && isCustom.value) {
      return true;
    }
    return false;
  });

  const popupVisible = computed(() => {
    return !props.disabled && (typeof props.open === 'boolean' ? props.open : defaultOpen.value);
  });

  const openPopup = () => {
    if (props.disabled || popupVisible.value) return;
    defaultOpen.value = true;
    props['onUpdate:open']?.(true);
    props.onOpen?.();

    currentValue.value = innerValue.value;
    const selected = shortcutSelectedIndex();

    if (selected !== -1) {
      currentShortcut.value = selected;
      const s = shortcutsComputed.value;
      isCustom.value = selected === s.length - 1 && s[selected].custom;
    }
  };

  const shortcutSelectedIndex = () => {
    if (currentValue.value && Array.isArray(currentValue.value)) {
      const formatedCurrentValue = currentValue.value.map((item) => {
        return `${item.getDate()}/${item.getMonth()}/${item.getFullYear()}`;
      });
      return shortcutsComputed.value.findIndex((shortcut: any) => {
        if (typeof shortcut.duration === 'number' && (currentValue.value as Date[]).length === 2) {
          const [start, end] = currentValue.value as Date[];
          return Math.abs(end.getTime() - start.getTime() - shortcut.duration) <= 60000;
        }
        const formatedShortcutValue = shortcut.onClick()
          ? shortcut.onClick().map((item: any) => {
              return `${item.getDate()}/${item.getMonth()}/${item.getFullYear()}`;
            })
          : null;

        if (!formatedShortcutValue) return true;
        return formatedCurrentValue.toString() === formatedShortcutValue.toString();
      });
    }
    return -1;
  };

  const closePopup = () => {
    pendingRangeStart.value = null;
    currentValue.value = innerValue.value;
    innerCurrentValue = null;

    if (!popupVisible.value) return;

    defaultOpen.value = false;
    props['onUpdate:open']?.(false);
    props.onClose?.();
  };

  const closePopupOutside = () => {
    closePopup();
  };

  let popupOpenOnInputMousedown = false;

  const handleInputMousedown = () => {
    popupOpenOnInputMousedown = popupVisible.value;
  };

  const handleInputClick = () => {
    const shouldClose = popupOpenOnInputMousedown;
    popupOpenOnInputMousedown = false;

    if (shouldClose) {
      closePopup();
      return;
    }

    openPopup();
  };

  const setCustomShortcut = () => {
    if (shortcutsComputed.value.length > 0) {
      shortcutsComputed.value.forEach((s: any) => {
        s.selected = false;
        if (s.custom) {
          s.selected = true;
        }
      });
    }
  };

  const formatDate = (date: Date, fmt?: string): string => {
    fmt = fmt || props.format;
    if (isPlainObject(props.formatter) && typeof props.formatter.stringify === 'function') {
      return props.formatter.stringify(date, fmt);
    }
    return format(date, fmt, { locale: locale.value.formatLocale });
  };

  const parseDate = (value: string, fmt?: string): Date => {
    fmt = fmt || props.format;
    if (isPlainObject(props.formatter) && typeof props.formatter.parse === 'function') {
      return props.formatter.parse(value, fmt);
    }
    const backupDate = new Date();
    return parse(value, fmt, { locale: locale.value.formatLocale, backupDate });
  };

  const value2date = (value: unknown) => {
    switch (props.valueType) {
      case 'date':
        return value instanceof Date ? new Date(value.getTime()) : new Date(NaN);
      case 'timestamp':
        return typeof value === 'number' ? new Date(value) : new Date(NaN);
      case 'format':
        return typeof value === 'string' ? parseDate(value) : new Date(NaN);
      default:
        return typeof value === 'string' ? parseDate(value, props.valueType) : new Date(NaN);
    }
  };

  const date2value = (date: Date | null) => {
    if (!isValidDate(date)) return null;
    switch (props.valueType) {
      case 'date':
        return date;
      case 'timestamp':
        return date.getTime();
      case 'format':
        return formatDate(date);
      default:
        return formatDate(date, props.valueType);
    }
  };

  let innerCurrentValue: Date | Date[] | null = null;

  const innerValue = computed(() => {
    const value = props.value;
    if (props.range) {
      return (Array.isArray(value) ? value.slice(0, 2) : [null, null]).map(value2date);
    }
    if (props.multiple) {
      return (Array.isArray(value) ? value : []).map(value2date);
    }
    return value2date(value);
  });

  const emitValue = (date: Date | Date[] | null | null[], type?: string, close = true) => {
    const value = Array.isArray(date) ? date.map(date2value) : date2value(date);
    props['onUpdate:value']?.(value);
    props.onChange?.(value, type);
    if (close) {
      closePopup();
    }
    return value;
  };

  // cache
  const currentValue = ref<Date | Date[]>(new Date());
  watchEffect(() => {
    if (popupVisible.value) {
      currentValue.value = innerValue.value;
      shortcutsComputed.value.forEach((value: any, key: any) => {
        value.selected = false;
        if (key === currentShortcut.value) {
          value.selected = true;
        }
      });
    }
  });

  const checkRangeValidation = (
    startDate: Date,
    endDate: Date | null
  ): { isValid: boolean; errorTexts: string[] } => {
    if (!endDate) return { isValid: true, errorTexts: [] };
    if (!props.maxDaysRange) return { isValid: true, errorTexts: [] };

    let rules = [];
    if (Array.isArray(props.maxDaysRange)) {
      rules = props.maxDaysRange;
    } else {
      rules = [props.maxDaysRange];
    }

    const errors: string[] = [];
    for (const rule of rules) {
      if (typeof rule.days === 'number') {
        const diffDays =
          Math.round((startOfDay(endDate).getTime() - startOfDay(startDate).getTime()) / 86400000) +
          1;
        if (diffDays > rule.days) {
          errors.push(rule.text);
        }
      }

      if (typeof rule.validate === 'function') {
        if (!rule.validate([startDate, endDate])) {
          errors.push(rule.text);
        }
      }
    }

    return { isValid: errors.length === 0, errorTexts: errors.filter(Boolean) };
  };

  const handleSelectMaxLimit = (range: [Date, Date]) => {
    if (!Array.isArray(range) || !range[0] || !range[1]) {
      maxLimitReached.value = false;
      currentWarningTexts.value = [];
      return;
    }

    const [start, end] = range;
    const { isValid, errorTexts } = checkRangeValidation(start, end);

    maxLimitReached.value = !isValid;
    currentWarningTexts.value = errorTexts;
  };

  const hasPeriodFields = computed(
    () => !!props.periodFields && props.range && props.confirm && props.type === 'datetime'
  );

  const periodFieldsErrors = computed<Array<string | null>>(() => {
    const value = currentValue.value;
    if (!hasPeriodFields.value || !isValidDates(value) || value.length !== 2) return [null, null];
    const [start, end] = value;
    const config = props.periodFields!;
    const now = Date.now();
    const futureText = config.futureText || 'Future dates are not allowed';
    const isFuture = (d: Date) => !config.allowFuture && d.getTime() > now;
    return [
      isFuture(start) ? futureText : null,
      end.getTime() <= start.getTime()
        ? config.endBeforeStartText || 'End must be after start'
        : isFuture(end)
        ? futureText
        : null,
    ];
  });

  const handleSelect = (val: Date | Date[], type: string) => {
    pendingRangeStart.value = null;
    if (props.range && Array.isArray(val)) {
      handleSelectMaxLimit(val as [Date, Date]);
    }

    innerCurrentValue = val;
    if (props.confirm) {
      currentValue.value = val;
    } else {
      // type === 'datetime', click the time should close popup
      emitValue(val, type, !props.multiple && (type === props.type || type === 'time'));
    }
  };

  // first day of a range being picked; the calendar value is restored right after, so it is kept here
  const pendingRangeStart = ref<Date | null>(null);

  const handleSelectOneDate = (val: any) => {
    setCustomShortcut();
    pendingRangeStart.value = Array.isArray(val) && isValidDate(val[0]) ? val[0] : null;
    const val2 = currentValue.value;
    currentValue.value = val;
    currentValue.value = val2;
  };

  const disabledCalendarDate = (date: Date): boolean => {
    if (props.disabledDate(date)) return true;

    const start = pendingRangeStart.value;
    if (!props.range || !start) return false;
    const [from, to] = date < start ? [date, start] : [start, date];
    return !checkRangeValidation(from, to).isValid;
  };

  const handleConfirm = () => {
    const value = emitValue(currentValue.value);
    props.onConfirm?.(value);
  };

  const handleCancel = () => {
    shortcutsComputed.value.forEach((value: any, key: any) => {
      value.selected = false;
      if (key === currentShortcut.value) {
        value.selected = true;
      }
    });
    closePopup();
  };

  const handleSelectShortcut = (evt: any) => {
    if (!props.shortcutsCalendarAlwaysOpen) isCustom.value = false;
    const index = parseInt(evt.currentTarget.getAttribute('data-index'), 10);
    const previous = shortcutsComputed.value.find((s: any) => s.selected && !s.custom);
    shortcutsComputed.value.forEach((shortcut: any) => {
      shortcut.selected = false;
    });
    const item = shortcutsComputed.value[index];
    item.selected = true;
    if (typeof item === 'object' && typeof item.onClick === 'function') {
      if (item.custom) {
        isCustom.value = true;
      }
      const date = item.custom && hasPeriodFields.value ? previous?.onClick?.() : item.onClick();
      if (item.custom && hasPeriodFields.value) {
        if (date) {
          innerCurrentValue = date;
          currentValue.value = date;
        }
        return;
      }
      if (date) {
        innerCurrentValue = date;
        if (props.confirm) {
          currentValue.value = date;
        } else {
          emitValue(date, '', !props.confirm);
        }
      }
    }
  };

  const disabledDateTime = (v: Date) => {
    return props.disabledDate(v) || props.disabledTime(v);
  };

  /*
  const renderContent2 = (slotProps: SlotProps) => {
    if (props.range) {
      const Content =
        props.type === 'time'
          ? TimeRange
          : props.type === 'datetime'
          ? DateTimeRange
          : CalendarRange;
      return h(new Content(), pick({ ...props, ...slotProps }, Content.props));
    } else {
      const Content =
        props.type === 'time' ? TimePanel : props.type === 'datetime' ? DateTime : Calendar;
      return h(new Content(), pick({ ...props, ...slotProps }, Content.props));
    }
  };
  */

  // shortcut: drops everything from the first hour token on, formats with the time before the date are not handled
  const getDateOnlyFormat = () =>
    props.periodFields?.dateOnlyFormat || props.format.replace(/[\s,T]*[Hh]{1,2}.*$/, '');

  const renderPeriodText = (value: Date | Date[]) => {
    if (!isValidRangeDate(value)) return '';
    const [start, end] = value;
    const dateOnly =
      start.getHours() === 0 &&
      start.getMinutes() === 0 &&
      end.getHours() === 23 &&
      end.getMinutes() === 59;
    const fmt = dateOnly ? getDateOnlyFormat() : props.format;
    return [start, end].map((d) => formatDate(d, fmt)).join(props.separator || ' - ');
  };

  const renderContent = (slotProps: SlotProps) => {
    const { prefixClass } = props;
    const componentMap = {
      default: Calendar,
      time: TimePanel,
      datetime: DateTime,
    };
    const componentRangeMap = {
      default: CalendarRange,
      time: TimeRange,
      datetime: DateTimeRange,
    };
    const map = props.range ? componentRangeMap : componentMap;
    const selectComponent = (type: string) => {
      if (type === 'time') {
        return map.time;
      }
      if (type === 'datetime') {
        return map.datetime;
      }
      return map.default;
    };

    const Component = selectComponent(props.type);

    const componentProps = {
      ...props,
      ...slotProps,
      disabledDate: disabledCalendarDate,
      periodFields: hasPeriodFields.value ? props.periodFields : undefined,
      periodFieldsErrors: periodFieldsErrors.value,
      periodFieldsFormatDate: (d: Date) => formatDate(d, getDateOnlyFormat()),
    };

    const content = <Component {...pick(componentProps, Component.props)} />;

    let infoContent = null;

    const texts = [
      ...(props.infoFixedText ? [props.infoFixedText] : []),
      ...(maxLimitReached.value && isCustom.value ? currentWarningTexts.value : []),
      ...new Set(periodFieldsErrors.value.filter((t): t is string => !!t)),
    ];

    if (texts.length > 0) {
      infoContent = (
        <div class={`${prefixClass}-footer-warnings-container`}>
          {texts.map((text, index) => (
            <div key={index} class={`${prefixClass}-footer-warning`}>
              <i style="font-size: 16px;" class="locke locke-error_outline"></i>
              <span>{text}</span>
            </div>
          ))}
        </div>
      );
    }

    const contentHtml = (
      <div class={`${prefixClass}-datepicker-body${props.columnCalendar ? ' wrapper-column' : ''}`}>
        {h(content, pick({ ...props, ...slotProps }, content.props))}
        {infoContent}
      </div>
    );

    if (!props.shortcutsCalendarAlwaysOpen && isCustom.value) {
      return <div class={`${prefixClass}-expand`}>{contentHtml}</div>;
    }
    if (props.shortcutsCalendarAlwaysOpen) {
      return contentHtml;
    }
    return '';
  };

  const renderSidebar = (slotProps: SlotProps) => {
    const { prefixClass } = props;
    return (
      <div class={[`${prefixClass}-datepicker-sidebar`]}>
        {slots.sidebar?.(slotProps)}
        {(shortcutsComputed.value || []).map((v: any, i: any) => {
          return (
            <button
              key={i}
              data-index={i}
              type="button"
              class={`${prefixClass}-btn ${prefixClass}-btn-text ${prefixClass}-btn-shortcut ${
                v.selected ? 'active' : ''
              }`}
              onClick={handleSelectShortcut}
            >
              {v.text}
            </button>
          );
        })}
      </div>
    );
  };

  return () => {
    const { prefixClass, disabled, inline, confirm, range, popupClass, popupStyle, appendToBody } =
      props;

    const slotProps = {
      value: currentValue.value,
      ['onUpdate:value']: handleSelect,
      selectone: handleSelectOneDate,
      emit: emitValue,
    };

    const header = slots.header && (
      <div class={`${prefixClass}-datepicker-header`}>{slots.header(slotProps)}</div>
    );

    const footer = (slots.footer || confirm) && (
      <div class={`${prefixClass}-datepicker-footer`}>
        {slots.footer?.(slotProps)}
        {props.confirm || props.cancel ? (
          <div class={`${prefixClass}-footer-buttons`}>
            {props.cancel && isCustom.value ? (
              <button
                type="button"
                class={`${prefixClass}-btn ${prefixClass}-datepicker-btn-cancel`}
                onClick={handleCancel}
              >
                {props.cancelText}
              </button>
            ) : (
              <div />
            )}
            {confirm && (
              <button
                type="button"
                class={`${prefixClass}-btn ${prefixClass}-datepicker-btn-confirm`}
                onClick={handleConfirm}
                disabled={maxLimitReached.value || periodFieldsErrors.value.some(Boolean)}
              >
                {props.confirmText}
              </button>
            )}
          </div>
        ) : null}
      </div>
    );

    const sidebar =
      slots.sidebar || shortcutsComputed.value.length ? renderSidebar(slotProps) : null;

    const content = (
      <div
        class={[
          `${prefixClass}-datepicker-content`,
          hasShortcutCustomCalendar.value ? 'collapsed' : '',
        ]}
      >
        {sidebar}
        {renderContent(slotProps)}
      </div>
    );

    return (
      <div
        ref={container}
        class={{
          [`${prefixClass}-datepicker`]: true,
          [`${prefixClass}-datepicker-range`]: range,
          [`${prefixClass}-datepicker-inline`]: inline,
          disabled,
        }}
      >
        <PickerInput
          {...pick(props, pickerInputBaseProps)}
          renderInputText={hasPeriodFields.value ? renderPeriodText : props.renderInputText}
          inputAttr={
            hasPeriodFields.value
              ? {
                  size: renderPeriodText(innerCurrentValue || innerValue.value).length || 20,
                  ...props.inputAttr,
                }
              : props.inputAttr
          }
          value={innerCurrentValue || innerValue.value}
          formatDate={formatDate}
          parseDate={parseDate}
          disabledDate={disabledDateTime}
          onChange={emitValue}
          onMousedown={handleInputMousedown}
          onClick={handleInputClick}
          onFocus={openPopup}
          onBlur={closePopup}
          v-slots={pick(slots, ['icon-calendar', 'icon-clear', 'input'])}
        />
        {!inline ? (
          <Popup
            className={[popupClass]}
            style={popupStyle}
            visible={popupVisible.value}
            appendToBody={appendToBody}
            getRelativeElement={getContainer}
            onClickOutside={closePopupOutside}
          >
            {header}
            {content}
            {footer}
          </Popup>
        ) : (
          <div class={`${prefixClass}-datepicker-main`}>
            {header}
            {content}
            {footer}
          </div>
        )}
      </div>
    );
  };
}

const pickerbaseProps = keys<PickerBaseProps>()([
  'value',
  'valueType',
  'type',
  'format',
  'formatter',
  'lang',
  'prefixClass',
  'appendToBody',
  'open',
  'popupClass',
  'popupStyle',
  'confirm',
  'confirmText',
  'shortcuts',
  'disabledDate',
  'disabledTime',
  'inline',
  'cancel',
  'cancelText',
  'isCustomSelected',
  'shortcutsCalendarAlwaysOpen',
  'columnCalendar',
  'titleFormat',
  'maxDaysRange',
  'infoFixedText',
  'periodFields',
  'timeLabels',
  'onOpen',
  'onClose',
  'onConfirm',
  'onChange',
  'onUpdate:open',
  'onUpdate:value',
]);

const pickerProps = [...pickerbaseProps, ...pickerInputBaseProps];

export default defineVueComponent(Picker, pickerProps);
