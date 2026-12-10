import { mount, VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import DatePicker from '../lib/DatePicker';

let wrapper: VueWrapper<any>;

afterEach(() => {
  wrapper.unmount();
});

const mountPicker = async (props: Record<string, any> = {}) => {
  wrapper = mount(DatePicker, {
    props: {
      range: true,
      type: 'datetime',
      confirm: true,
      open: true,
      appendToBody: false,
      shortcutsCalendarAlwaysOpen: true,
      format: 'DD/MM/YYYY HH:mm',
      periodFields: {},
      shortcuts: { items: [{ text: 'Never', onClick: () => null }] },
      value: [new Date(2019, 9, 1, 10, 0), new Date(2019, 9, 5, 12, 30)],
      ...props,
    },
  });
  await nextTick();
  return wrapper;
};

const clickDays = async (from: number, to: number) => {
  const tds = wrapper.findAll('.mx-table-date td');
  await tds[from].trigger('click');
  await tds[to].trigger('click');
};

describe('PeriodFields', () => {
  it('shows the start and end date with editable time', async () => {
    await mountPicker();
    const inputs = wrapper.findAll('.mx-period-fields input');
    expect(inputs.map((i) => (i.element as HTMLInputElement).value)).toEqual([
      '01/10/2019',
      '10:00',
      '05/10/2019',
      '12:30',
    ]);
  });

  it('uses the date part of format when dateOnlyFormat is not set', async () => {
    await mountPicker({ format: 'YYYY-MM-DD HH:mm:ss' });
    const date = wrapper.find('.mx-period-fields-date').element as HTMLInputElement;
    expect(date.value).toBe('2019-10-01');
  });

  it('prefers dateOnlyFormat over the format', async () => {
    await mountPicker({
      format: 'YYYY-MM-DD HH:mm',
      periodFields: { dateOnlyFormat: 'DD.MM.YYYY' },
    });
    const date = wrapper.find('.mx-period-fields-date').element as HTMLInputElement;
    expect(date.value).toBe('01.10.2019');
  });

  it('resets the time to 00:00 and 23:59 when new dates are picked', async () => {
    await mountPicker();
    await clickDays(10, 12);
    const times = wrapper
      .findAll('.mx-period-fields-time')
      .map((i) => (i.element as HTMLInputElement).value);
    expect(times).toEqual(['00:00', '23:59']);
  });

  it('keeps a time edited by the user when new dates are picked', async () => {
    await mountPicker();
    const startTime = wrapper.find('.mx-period-fields-time');
    (startTime.element as HTMLInputElement).value = '08:15';
    await startTime.trigger('change');
    await clickDays(10, 12);
    const times = wrapper
      .findAll('.mx-period-fields-time')
      .map((i) => (i.element as HTMLInputElement).value);
    expect(times).toEqual(['08:15', '23:59']);
  });

  it('disables confirm and shows the error when the end is not after the start', async () => {
    await mountPicker({ value: [new Date(2019, 9, 1, 10, 0), new Date(2019, 9, 1, 12, 30)] });
    const endTime = wrapper.findAll('.mx-period-fields-time')[1];
    (endTime.element as HTMLInputElement).value = '09:00';
    await endTime.trigger('change');
    expect(wrapper.findAll('.mx-period-fields-time')[1].classes()).toContain('error');
    expect(wrapper.find('.mx-footer-warning').text()).toBe('End must be after start');
    const marked = wrapper.findAll('.mx-table-date td.active').map((td) => td.attributes('title'));
    expect(marked).toContain('2019-10-01');
    expect(wrapper.find('.mx-datepicker-btn-confirm').attributes('disabled')).toBeDefined();
  });

  it('ignores an invalid time text', async () => {
    await mountPicker();
    const startTime = wrapper.find('.mx-period-fields-time');
    (startTime.element as HTMLInputElement).value = '25:99';
    await startTime.trigger('change');
    expect((startTime.element as HTMLInputElement).value).toBe('10:00');
  });

  it('rejects a future end time', async () => {
    const start = new Date();
    start.setMinutes(start.getMinutes() - 10);
    const end = new Date();
    end.setDate(end.getDate() + 1);
    await mountPicker({
      value: [start, end],
      periodFields: { futureText: 'No future dates' },
    });
    expect(wrapper.find('.mx-footer-warning').text()).toBe('No future dates');
    expect(wrapper.findAll('.mx-period-fields-time')[1].classes()).toContain('error');
    expect(wrapper.find('.mx-datepicker-btn-confirm').attributes('disabled')).toBeDefined();
  });

  it('shows only the dates when the range covers whole days', async () => {
    await mountPicker({ value: [new Date(2019, 9, 1, 0, 0), new Date(2019, 9, 5, 23, 59)] });
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe(
      '01/10/2019 - 05/10/2019'
    );
  });

  it('selects the shortcut by duration, not by day', async () => {
    const hour = 3600000;
    const end = new Date();
    const start = new Date(end.getTime() - hour);
    await mountPicker({
      value: [start, end],
      shortcuts: {
        customShortcut: true,
        items: [
          { text: '3 hours', duration: 3 * hour, onClick: () => [new Date(), new Date()] },
          { text: '60 minutes', duration: hour, onClick: () => [new Date(), new Date()] },
        ],
      },
    });
    const active = wrapper.findAll('.mx-btn-shortcut.active');
    expect(active.map((b) => b.text())).toEqual(['60 minutes']);
  });

  it('opens custom with the period of the previous shortcut', async () => {
    const hour = 3600000;
    await mountPicker({
      shortcutsCalendarAlwaysOpen: false,
      shortcuts: {
        customShortcut: true,
        items: [
          {
            text: '60 minutes',
            duration: hour,
            onClick: () => [new Date(2019, 9, 1, 13, 49), new Date(2019, 9, 1, 14, 49)],
          },
        ],
      },
    });
    const buttons = wrapper.findAll('.mx-btn-shortcut');
    await buttons[0].trigger('click');
    await buttons[1].trigger('click');
    const inputs = wrapper.findAll('.mx-period-fields input');
    expect(inputs.map((i) => (i.element as HTMLInputElement).value)).toEqual([
      '01/10/2019',
      '13:49',
      '01/10/2019',
      '14:49',
    ]);
  });

  it('shows the previous month on the left when the period fits in one month', async () => {
    await mountPicker({ value: [new Date(2019, 9, 1, 10, 0), new Date(2019, 9, 5, 12, 30)] });
    const titles = wrapper.findAll('.mx-calendar-header-label').map((h) => h.text());
    expect(titles[1]).toContain('Oct');
    expect(titles[0]).toContain('Sep');
  });

  it('disables the days beyond the max range after the first day is picked', async () => {
    await mountPicker({ maxDaysRange: { days: 5, text: 'Up to 5 days' } });
    await wrapper.find('.mx-table-date td[title="2019-10-10"]').trigger('click');
    const isDisabled = (title: string) =>
      wrapper.findAll(`.mx-table-date td[title="${title}"]`)[0].classes().includes('disabled');
    expect(isDisabled('2019-10-14')).toBe(false);
    expect(isDisabled('2019-10-15')).toBe(true);
    expect(isDisabled('2019-10-05')).toBe(true);
  });
});
