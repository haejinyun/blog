import { expect, test } from '@playwright/test';
import { siteConfig } from '../../lib/config';
import {
  draftPosts,
  postsWithImage,
  postsWithThumbnail,
  publishedPosts,
} from '../support/built-content';

test.describe('/blog 글 목록', () => {
  test('공개 글이 최신순으로 모두 보인다', async ({ page }) => {
    await page.goto('/blog');

    const titles = page.locator('main article h2');
    await expect(titles).toHaveText(publishedPosts.map((post) => post.title));
  });

  test('목록 아래에 이전 블로그(velog) 링크가 새 탭으로 열리게 있다', async ({ page }) => {
    await page.goto('/blog');

    const link = page.getByRole('complementary', { name: '이전 글 안내' }).getByRole('link');
    await expect(link).toHaveAttribute('href', siteConfig.previousBlogUrl);
    await expect(link).toHaveAttribute('target', '_blank');
  });

  test('목록 행의 제목이 아닌 곳(설명)을 눌러도 글 상세로 이동한다', async ({ page }) => {
    const [latest] = publishedPosts;
    test.skip(!latest, '공개 글이 없음');
    if (!latest) return;

    await page.goto('/blog');
    // 설명 문단 위는 늘린 링크 영역이 덮고 있다. 사용자처럼 그 위치를 마우스로 누른다
    const description = page.locator('main article').first().getByText(latest.description);
    const box = await description.boundingBox();
    if (!box) throw new Error('설명 문단이 화면에 없음');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    await expect(page).toHaveURL(`/blog/${latest.slug}`);
  });

  test('목록 행 안의 태그를 누르면 글이 아니라 태그 페이지로 이동한다', async ({ page }) => {
    const post = publishedPosts.find((entry) => entry.tags.length > 0);
    test.skip(!post, '태그가 달린 글이 없음');
    if (!post) return;

    const [tag] = post.tags;
    await page.goto('/blog');
    await page
      .locator('main article')
      .filter({ hasText: post.title })
      .getByRole('link', { name: `#${tag}`, exact: true })
      .click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`#${tag}`);
  });

  test('draft 글은 목록에 없다', async ({ page }) => {
    test.skip(draftPosts.length === 0, 'draft 글이 없음');
    await page.goto('/blog');

    for (const draft of draftPosts) {
      await expect(page.getByText(draft.title)).toHaveCount(0);
    }
  });

  test('목록에서 글을 누르면 상세 페이지가 열린다', async ({ page }) => {
    const [latest] = publishedPosts;
    test.skip(!latest, '공개 글이 없음');
    if (!latest) return;

    await page.goto('/blog');
    await page.getByRole('link', { name: latest.title }).click();

    await expect(page).toHaveURL(`/blog/${latest.slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(latest.title);
  });
});

test.describe('/blog/[slug] 글 상세', () => {
  for (const post of publishedPosts) {
    test(`"${post.slug}" 상세가 열린다`, async ({ page }) => {
      const response = await page.goto(`/blog/${post.slug}`);

      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(post.title);
      await expect(page).toHaveTitle(new RegExp(post.title));
    });
  }

  test('글 폴더 안 이미지가 정상 표시된다', async ({ page }) => {
    test.skip(postsWithImage.length === 0, '이미지가 있는 글이 없음');

    for (const post of postsWithImage) {
      await page.goto(`/blog/${post.slug}`);
      const images = page.locator('main article img');
      await expect(images.first()).toBeVisible();

      for (const image of await images.all()) {
        await image.scrollIntoViewIfNeeded();
        await expect
          .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
          .toBeGreaterThan(0);
      }
    }
  });

  test('draft 글 주소는 404 페이지를 낸다', async ({ page }) => {
    test.skip(draftPosts.length === 0, 'draft 글이 없음');

    for (const draft of draftPosts) {
      const response = await page.goto(`/blog/${draft.slug}`);
      expect(response?.status()).toBe(404);
    }
  });

  test('존재하지 않는 slug 는 404 페이지를 낸다', async ({ page }) => {
    const response = await page.goto('/blog/this-post-does-not-exist');

    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('페이지를 찾을 수 없습니다');
  });
});

test.describe('대표 이미지', () => {
  test('목록에 미리보기 이미지가 있는 글만 이미지가 보이고 정상 표시된다', async ({ page }) => {
    await page.goto('/blog');

    for (const post of publishedPosts) {
      const item = page.locator('main article').filter({ hasText: post.title });
      const image = item.locator('img');
      if (!post.previewImage) {
        await expect(image).toHaveCount(0);
        continue;
      }
      await expect(image).toHaveAttribute('src', post.previewImage);
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBeGreaterThan(0);
    }
  });

  test('대표 이미지가 있는 글은 상단에 대표 이미지가 보인다', async ({ page }) => {
    test.skip(postsWithThumbnail.length === 0, '대표 이미지가 있는 글이 없음');

    for (const post of postsWithThumbnail) {
      await page.goto(`/blog/${encodeURIComponent(post.slug)}`);
      const cover = page.locator('main > article > img');
      await expect(cover).toHaveAttribute('src', post.thumbnail ?? '');
      await expect(cover).toBeInViewport();
      await expect
        .poll(() => cover.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBeGreaterThan(0);
    }
  });
});
