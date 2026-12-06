/** Shuffle without repetition; a fresh round must not repeat its predecessor. */
export function createDrawDeck(ids: string[], previous?: string, random = Math.random): string[] {
  const deck = [...new Set(ids)];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  if (deck.length > 1 && deck[0] === previous) [deck[0], deck[1]] = [deck[1], deck[0]];
  return deck;
}
