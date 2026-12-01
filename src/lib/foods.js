// Орієнтовний вміст нутрієнта в 100 г продукту (таблиці USDA / типові значення). Для круп і макаронів — суха вага.
// piece — вага однієї штуки/ложки, г (для підказки «≈ N шт»).
export const FOODS = {
  protein: [
    { id: 'chickenRaw', per: 23 },
    { id: 'chickenCooked', per: 31 },
    { id: 'beefCooked', per: 27 },
    { id: 'salmonRaw', per: 20 },
    { id: 'egg', per: 12.6, piece: 50 }
  ],
  fat: [
    { id: 'oliveOil', per: 100, piece: 13 },
    { id: 'butter', per: 82 },
    { id: 'almond', per: 50 },
    { id: 'avocado', per: 15 },
    { id: 'egg', per: 10, piece: 50 }
  ],
  carbs: [
    { id: 'rice', per: 78 },
    { id: 'buckwheat', per: 72 },
    { id: 'oats', per: 66 },
    { id: 'potato', per: 17 },
    { id: 'banana', per: 23, piece: 120 }
  ]
};

// скільки грамів продукту дає потрібну кількість нутрієнта (округлення до 5 г)
export const gramsFor = (need, per) => Math.max(5, Math.round(((need / per) * 100) / 5) * 5);
