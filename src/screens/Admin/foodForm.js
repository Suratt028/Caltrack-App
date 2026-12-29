// The admin food form: one form adds a food and edits one. No React here, so it can be tested.

export const EMPTY_FOOD = { foodId: '', nameTh: '', nameEn: '', kcal: '', protein_g: '', carbAvailable_g: '', fat_g: '' };

export const FOOD_FIELDS = [
  ['foodId', 'Food ID'],
  ['nameTh', 'Thai name'],
  ['nameEn', 'English name'],
  ['kcal', 'kcal /100g'],
  ['protein_g', 'Protein (g)'],
  ['carbAvailable_g', 'Carbs (g)'],
  ['fat_g', 'Fat (g)'],
];

const TEXT_FIELDS = ['foodId', 'nameTh', 'nameEn'];
export const isNumberField = (field) => !TEXT_FIELDS.includes(field);

const cleanValue = (field, value) => {
  const text = String(value).trim();
  if (!isNumberField(field)) return text;
  // Blank means "not measured", which the food database keeps as missing, not 0.
  return text === '' ? undefined : Number(text);
};

const cleanForm = (form) => Object.fromEntries(FOOD_FIELDS.map(([field]) => [field, cleanValue(field, form[field])]));

/** A food from the table as form text; values the table does not have stay blank. */
export function foodToForm(food) {
  return Object.fromEntries(FOOD_FIELDS.map(([field]) => [field, String(food[field] ?? '')]));
}

/** What is wrong with the form in Thai, or '' when it can be saved. */
export function foodFormError(form) {
  const values = cleanForm(form);
  if (!values.foodId || !values.nameTh) return 'กรอก Food ID และชื่อภาษาไทย';
  const badNumber = FOOD_FIELDS.some(([field]) => isNumberField(field) && values[field] !== undefined
    && !(Number.isFinite(values[field]) && values[field] >= 0));
  return badNumber ? 'ค่าสารอาหารต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป' : '';
}

/** Body for POST: every value; blank numbers are left out. */
export const newFoodBody = cleanForm;

/**
 * Body for PATCH: only the fields the admin changed. A number that was cleared is sent
 * as null, which the server and the app read as "not measured" - never as 0.
 */
export function changedFoodFields(food, form) {
  const before = cleanForm(foodToForm(food));
  const after = cleanForm(form);
  return Object.fromEntries(FOOD_FIELDS
    .filter(([field]) => field !== 'foodId' && after[field] !== before[field])
    .map(([field]) => [field, after[field] ?? null]));
}
