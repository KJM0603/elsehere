import type { FreeInputRule } from '../game/types';

/**
 * 직접 입력한 답을 비교하기 쉽게 정리합니다. 모든 대화 대본의 키워드가 이 규칙을 기준으로 작성됩니다.
 * 소문자 → 둥근 따옴표(’‘)를 ' 로 → a-z, 0-9, 공백, ' 외의 문자 제거 → 공백 정리 → 앞뒤 공백 제거
 */
export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9 ']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 정리된 입력 안에 키워드가 단어 경계(문장 처음/끝 또는 공백)에 맞춰 들어 있는지 확인합니다. */
export function containsKeyword(normalizedInput: string, keyword: string): boolean {
  const target = normalizeAnswer(keyword);
  // 비어 있는 키워드는 무엇이든 통과시키므로 일치하지 않는 것으로 봅니다.
  if (!target || !normalizedInput) return false;
  return ` ${normalizedInput} `.includes(` ${target} `);
}

/** 키워드 묶음 중 하나라도 그 안의 키워드가 모두 들어 있으면 통과입니다. */
export function matchesFreeInput(rule: Pick<FreeInputRule, 'accept'>, text: string): boolean {
  const input = normalizeAnswer(text);
  if (!input) return false;
  return rule.accept.some(
    (group) => group.length > 0 && group.every((keyword) => containsKeyword(input, keyword)),
  );
}
