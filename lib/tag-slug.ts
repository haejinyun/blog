/**
 * 태그 이름 → 주소 조각. 화면에는 태그 이름을 그대로 보여주고 주소에만 쓴다.
 * 점(.)은 하이픈으로 바꾼다 ('Node.js' → 'Node-js'). '/tags/Node.js' 는 끝이 파일 확장자처럼 보여서
 * 정적 서버가 'Node.js.html' 을 찾지 않기 때문이다. 다른 문자는 그대로 둔다 (기존 태그 주소 유지).
 * 링크(lib/routes.ts), 태그 페이지, 빌드 검증(velite.config.ts)이 모두 이 함수를 쓴다.
 */
export function toTagSlug(tag: string): string {
  return tag.replaceAll('.', '-');
}
