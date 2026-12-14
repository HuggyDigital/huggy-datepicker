<template>
  <div class="box">
    <date-picker
      v-model:value="value"
      type="datetime"
      range
      confirm
      :period-fields="{
        startLabel: 'Start',
        endLabel: 'End',
        endBeforeStartText: 'End must be after start',
        futureText: 'Future dates are not allowed',
        allowFuture: false,
      }"
      :max-days-range="{ days: 30, text: 'Maximum range is 30 days' }"
    ></date-picker>
  </div>
</template>

<script>
export default {
  name: 'PeriodFields',
  data() {
    return {
      value: [new Date(2019, 9, 8, 9, 0), new Date(2019, 9, 19, 18, 30)],
    };
  },
};
</script>
