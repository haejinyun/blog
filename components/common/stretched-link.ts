/**
 * 목록 행 전체를 눌러도 이동하게 하는 "늘린 링크(stretched link)".
 * 링크의 ::after 를 가장 가까운 relative 조상(행) 전체로 펼친다. 행 전체를 <a> 로 감싸지 않는 이유는
 * 행 안의 태그 링크가 링크 안의 링크(잘못된 HTML)가 되기 때문이다.
 *
 * 사용법: 행에 STRETCHED_LINK_ROW, 대표 링크에 STRETCHED_LINK, 행 안의 다른 링크에 ABOVE_STRETCHED_LINK.
 * 화면 읽기 프로그램에는 지금처럼 대표 링크 하나와 다른 링크들로 읽힌다.
 */
export const STRETCHED_LINK_ROW = 'relative';
export const STRETCHED_LINK = "after:absolute after:inset-0 after:content-['']";
export const ABOVE_STRETCHED_LINK = 'relative z-10';
