// Session scoped to this tab. Never persist credentials in web storage.
const tokens = new Map<string, string>();
export async function getItemAsync(key: string) {
  return tokens.get(key) ?? null;
}
export async function setItemAsync(key: string, value: string) {
  tokens.set(key, value);
}
export async function deleteItemAsync(key: string) {
  tokens.delete(key);
}
