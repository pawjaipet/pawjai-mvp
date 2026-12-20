const traits: [number, string, RegExp][] = [
  [0, "Small", /\b(small|tiny|little)\b|ตัวเล็ก|ขนาดเล็ก|พันธุ์เล็ก/],
  [0, "Medium", /\bmedium(?![ -](energy|activity))\b|ตัวกลาง|ขนาดกลาง/],
  [0, "Large", /\b(large|big|giant)\b|ตัวใหญ่|ขนาดใหญ่|พันธุ์ใหญ่/],
  [3, "Low", /\b(calm|quiet|chill|relaxed|low[ -]energy|laid[ -]back)\b|ใจเย็น|สงบ|เรียบร้อย|ไม่ซน/],
  [3, "Medium", /\b(medium|moderate)[ -](energy|activity)\b|พลังงานปานกลาง/],
  [3, "High", /\b(active|energetic|playful|high[ -]energy)\b|ขี้เล่น|พลังเยอะ|ชอบวิ่ง/],
  [5, "Very cuddly and affectionate", /\b(cuddly|affectionate|snuggly)\b|ขี้อ้อน|ชอบกอด/],
  [5, "Independent", /\bindependent\b|รักอิสระ/],
  [6, "Well-trained dogs only", /\b(well[ -])?trained\b|ฝึกมาแล้ว/],
  [8, "Friendly and playful", /\b(dog[ -]friendly|with (other )?dogs)\b|เข้ากับ(หมา|สุนัข)ตัวอื่น/],
  [9, "Cat-friendly", /\b(cats?[ -]friendly|with cats?|have a cat)\b|กับแมว|มีแมว/],
  [10, "Kid-friendly", /\b((kids?|child|children)[ -]friendly|with (young )?(kids|children|toddlers))\b|กับเด็ก|รักเด็ก|มีลูกเล็ก/],
];

const aliases: Record<string, RegExp> = {
  "Golden Retriever": /\bgolden\b|โกลเด้น|โกลเดน/,
  "Labrador Retriever": /\b(lab|labrador)\b|ลาบราดอร์/,
  "Siberian Husky": /\bhusky\b|ฮัสกี้/,
  "Mixed Breed": /\bmutt\b|พันธุ์ผสม/,
  "Thai Dog": /หมาไทย|สุนัขไทย/,
  "Thai Bangkaew": /บางแก้ว/,
  "Thai Ridgeback": /หลังอาน/,
  Poodle: /พุดเดิ้ล|พุดเดิล/,
  Chihuahua: /ชิวาวา/,
  Corgi: /คอร์กี้/,
  Pug: /ปั๊ก/,
  Beagle: /บีเกิล|บีเกิ้ล/,
};

export function describeDog(input: string, breeds: readonly string[]) {
  const text = input.toLowerCase().replace(/\s+/g, " ");
  // Avoid interpreting exclusions as positive requirements.
  if (/\b(no|not|without|avoid|never|isn['’]t|don['’]t|can['’]t)\b|ไม่(?!ซน)|ยกเว้น/.test(text)) return null;
  const answers: Record<number, string[]> = {};
  for (const [index, label, pattern] of traits) {
    if (pattern.test(text)) (answers[index] ??= []).push(label);
  }
  const names = breeds.filter(name => new RegExp("\\b" + name.toLowerCase() + "\\b").test(text) || aliases[name]?.test(text));
  const matched = names.filter(name => !names.some(other => other !== name && other.endsWith(" " + name)));
  if (matched.length) answers[2] = matched;
  const age: [number, number] = /\b(puppy|puppies|pup)\b|ลูกหมา|ลูกสุนัข/.test(text)
    ? [0, 1] : /\b(senior|elderly)\b|สูงวัย|หมาแก่/.test(text) ? [7, 7] : [0, 7];
  return Object.keys(answers).length || age[0] || age[1] !== 7 ? { answers, age } : null;
}
