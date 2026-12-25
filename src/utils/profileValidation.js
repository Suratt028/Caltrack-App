import { AGE_ERROR, AGE_LIMITS, calculateBMR, inProfileRange, validateProfile } from './calculations';

export { validateProfile };

const fields = {
  age: [...AGE_LIMITS, 'อายุ'],
  heightCm: [50, 250, 'ส่วนสูง'],
  weightKg: [20, 400, 'น้ำหนัก'],
};

export function numberError(value, key) {
  const [min, max, label] = fields[key];
  if (inProfileRange(value, min, max, key === 'age')) return '';
  return key === 'age'
    ? AGE_ERROR
    : `${label}ต้องเป็นตัวเลขระหว่าง ${min}–${max}`;
}

export function bodyError(body) {
  for (const key of Object.keys(fields)) {
    const error = numberError(body[key], key);
    if (error) return error;
  }
  return calculateBMR(body) === null ? 'ไม่สามารถคำนวณพลังงานได้ กรุณาตรวจสอบข้อมูลร่างกายอีกครั้ง' : '';
}
