// Finds dishes named in the chat in our own food table, so the calories shown and saved
// never come from the AI.
//
// GET /api/chat/foods?name=ข้าวมันไก่ต้ม&name=ส้มตำ
//   -> { matches: [{ name, confident, foods: [row, …] }] }   rows as in GET /api/foods/search
// confident: foods[0] is that dish. Otherwise the rows are only close and the user chooses.
const MAX_NAMES = 6;
const MAX_NAME_LENGTH = 80;
const MAX_FOODS = 5;
const CLOSE_ENOUGH = 30; // matchScore; below it the names share little but a word

function createChatFoods({ findFoodCandidates, isConfidentMatch, sendServerError }) {
  return async (req, res) => {
    const names = [...new Set([req.query.name].flat()
      .filter((name) => typeof name === 'string' && name.trim())
      .map((name) => name.trim().slice(0, MAX_NAME_LENGTH)))].slice(0, MAX_NAMES);
    try {
      const matches = [];
      for (const name of names) {
        const foods = (await findFoodCandidates(name, '', MAX_FOODS)).filter((food) => food.matchScore >= CLOSE_ENOUGH);
        matches.push({ name, confident: isConfidentMatch(foods[0]), foods });
      }
      return res.json({ matches });
    } catch (error) {
      return sendServerError(req, res, error);
    }
  };
}

module.exports = { createChatFoods, MAX_NAMES };
