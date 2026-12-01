import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/layout/page-heading';
import { PostList } from '@/components/post/post-list';
import { postRepository } from '@/lib/content';
import { decodeParam, toStaticParams } from '@/lib/route-params';
import { tagPath } from '@/lib/routes';
import { createPageMetadata } from '@/lib/seo/metadata';
import { toTagSlug } from '@/lib/tag-slug';

export const dynamicParams = false;

export async function generateStaticParams() {
  const tags = await postRepository.getAllTags();
  return toStaticParams(
    'tag',
    tags.map(({ tag }) => toTagSlug(tag)),
  );
}

/** 주소 조각('Node-js')에 해당하는 태그 이름('Node.js'). 없으면 null */
async function findTagFromParams(
  params: PageProps<'/tags/[tag]'>['params'],
): Promise<string | null> {
  const slug = decodeParam((await params).tag);
  const tags = await postRepository.getAllTags();
  return tags.find(({ tag }) => toTagSlug(tag) === slug)?.tag ?? null;
}

export async function generateMetadata({ params }: PageProps<'/tags/[tag]'>): Promise<Metadata> {
  const tag = await findTagFromParams(params);
  if (!tag) return {};
  return createPageMetadata({
    title: `#${tag}`,
    description: `"${tag}" 태그가 달린 글 목록`,
    path: tagPath(tag),
  });
}

export default async function TagPage({ params }: PageProps<'/tags/[tag]'>) {
  const tag = await findTagFromParams(params);
  if (!tag) notFound();
  const posts = await postRepository.getPostsByTag(tag);
  if (posts.length === 0) notFound();

  return (
    <>
      <PageHeading title={`#${tag}`} description={`${posts.length}개의 글`} />
      <PostList posts={posts} />
    </>
  );
}
