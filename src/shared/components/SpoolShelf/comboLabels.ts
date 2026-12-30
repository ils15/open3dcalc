/** Combinações com nome em português; as demais já são em inglês. */
const COMBO_LABEL_KEYS: Record<string, string> = {
  "tri-rose-blue-green": "spoolManager.combo.triRoseBlueGreen",
  "dual-blue-green": "spoolManager.combo.dualBlueGreen",
  "dual-purple-gold": "spoolManager.combo.dualPurpleGold",
  "dual-red-blue": "spoolManager.combo.dualRedBlue",
  "dual-gold-black": "spoolManager.combo.dualGoldBlack",
  "tri-red-gold-purple": "spoolManager.combo.triRedGoldPurple",
};

export function comboName(
  preset: { id: string; name: string },
  t: (key: string) => string,
): string {
  const key = COMBO_LABEL_KEYS[preset.id];
  return key ? t(key) : preset.name;
}
