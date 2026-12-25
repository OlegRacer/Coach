// Кнопка «+» у нижній панелі: сторінка може підмінити її дію (наприклад, у щоденнику «+» додає тренування за обраний день).
let fn = null;
export const setPlus = (f) => { fn = f; };
export const runPlus = () => {
  if (!fn) return false;
  fn();
  return true;
};
