/** 문자열로 32비트 시드를 만듭니다. (FNV-1a) */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** 0 이상 1 미만의 수를 차례로 돌려주는 작은 난수 생성기입니다. (mulberry32) */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** 같은 seedText에는 항상 같은 순서를 돌려주는 섞기입니다. 원본 배열은 바꾸지 않습니다. */
export function seededShuffle<T>(items: readonly T[], seedText: string): T[] {
  const random = createRandom(hashSeed(seedText));
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}
