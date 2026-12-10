import { format } from 'date-format-parse';
import { usePrefixClass } from '../context';
import { defineVueComponent } from '../vueUtil';

export interface PeriodFieldsConfig {
  startLabel?: string;
  endLabel?: string;
  endBeforeStartText?: string;
  futureText?: string;
  dateOnlyFormat?: string;
  allowFuture?: boolean;
}

export interface PeriodFieldsProps {
  value: Date[];
  startLabel: string;
  endLabel: string;
  errors: Array<string | null>;
  formatDate?: (date: Date) => string;
  onTimeChange: (index: 0 | 1, hours: number, minutes: number) => void;
}

const TIME_REGEX = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function PeriodFields(props: PeriodFieldsProps) {
  const prefixClass = usePrefixClass();

  const handleChange = (index: 0 | 1, evt: Event) => {
    const input = evt.target as HTMLInputElement;
    const match = TIME_REGEX.exec(input.value.trim());
    if (match) {
      props.onTimeChange(index, Number(match[1]), Number(match[2]));
    } else {
      input.value = format(props.value[index], 'HH:mm');
    }
  };

  const renderField = (index: 0 | 1, label: string) => {
    const date = props.value[index];
    const error = props.errors[index];
    return (
      <div class={`${prefixClass}-period-fields-group`}>
        <label class={`${prefixClass}-period-fields-label`}>{label}</label>
        <div class={`${prefixClass}-period-fields-fields`}>
          <input
            class={`${prefixClass}-period-fields-date`}
            type="text"
            readonly
            value={props.formatDate ? props.formatDate(date) : format(date, 'DD/MM/YYYY')}
          />
          <input
            class={[`${prefixClass}-period-fields-time`, error ? 'error' : '']}
            type="text"
            maxlength={5}
            placeholder="HH:mm"
            value={format(date, 'HH:mm')}
            key={date.getTime()}
            onChange={(evt: Event) => handleChange(index, evt)}
          />
        </div>
      </div>
    );
  };

  return () => (
    <div class={`${prefixClass}-period-fields`}>
      {renderField(0, props.startLabel)}
      {renderField(1, props.endLabel)}
    </div>
  );
}

export default defineVueComponent(PeriodFields, [
  'value',
  'startLabel',
  'endLabel',
  'errors',
  'formatDate',
  'onTimeChange',
]);
