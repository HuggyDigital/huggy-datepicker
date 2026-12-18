import { mount, VueWrapper } from '@vue/test-utils';
import { FunctionalComponent } from 'vue';
import { TableDate } from '../lib/calendar/TableDate';

let wrapper: VueWrapper<any>;

afterEach(() => {
  wrapper?.unmount();
});

describe('TableDate', () => {
  it('corrent render', () => {
    wrapper = mount(TableDate as FunctionalComponent<any>, {
      props: {
        isWeekMode: false,
        showWeekNumber: true,
        getWeekActive: () => false,
        getCellClasses: () => [],
        calendar: new Date(2019, 9, 1, 0, 0, 0),
        titleFormat: 'DD/MM/YYYY',
      },
    });
    expect(wrapper.element).toMatchSnapshot();
  });

  it('does not render rows without days of the current month', () => {
    wrapper = mount(TableDate as FunctionalComponent<any>, {
      props: {
        isWeekMode: false,
        getWeekActive: () => false,
        getCellClasses: () => [],
        calendar: new Date(2026, 10, 1, 0, 0, 0),
        titleFormat: 'YYYY-MM-DD',
      },
    });
    const rows = wrapper.findAll('.mx-date-row');
    expect(rows.length).toBe(5);
    expect(rows[0].find('td').attributes('title')).toBe('2026-11-01');
    expect(rows[rows.length - 1].findAll('td')[1].attributes('title')).toBe('2026-11-30');
  });
});
