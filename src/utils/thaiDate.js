// Thai dates with the Buddhist year, for display only. Hermes on Android gives
// the Gregorian year for 'th-TH' while browsers give the Buddhist one, and short
// weekdays differ too ("อา." or "อาทิตย์"), so the text is built here. Saved
// dates and API keys stay Gregorian (see todayKey).

const WEEKDAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const WEEKDAYS_LONG = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_LONG = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

const pad = (n) => String(n).padStart(2, '0');

// Every format takes a Date or anything new Date() reads, and gives "-" for a bad one.
const formatter = (format) => (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : format(date);
};

// In the device's time zone, like the day and month.
const buddhistYear = (date) => date.getFullYear() + 543;

const dayMonth = (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
const dayMonthYear = (d) => `${dayMonth(d)} ${buddhistYear(d)}`;

/** "อา. 27 ธ.ค." */
export const thaiDay = formatter((d) => `${WEEKDAYS_SHORT[d.getDay()]} ${dayMonth(d)}`);

/** "อา. 27 ธ.ค. 2569" */
export const thaiDate = formatter((d) => `${WEEKDAYS_SHORT[d.getDay()]} ${dayMonthYear(d)}`);

/** "วันอาทิตย์ที่ 27 ธันวาคม 2569", for screen readers */
export const thaiDateLong = formatter((d) => (
  `วัน${WEEKDAYS_LONG[d.getDay()]}ที่ ${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${buddhistYear(d)}`
));

/** "27 ธ.ค. 2569 09:05" */
export const thaiDateTime = formatter((d) => `${dayMonthYear(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`);

/** "27/12/2569", for tables */
export const thaiDateNumeric = formatter((d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${buddhistYear(d)}`);
