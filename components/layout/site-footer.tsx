import type { ComponentType, SVGProps } from 'react';
import { GitHubIcon } from '@/components/icons/github-icon';
import { LinkedInIcon } from '@/components/icons/linkedin-icon';
import { MailIcon } from '@/components/icons/mail-icon';
import { siteConfig } from '@/lib/config';
import { PaoriEasterEgg } from './paori-easter-egg';

interface FooterLink {
  label: string;
  href: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** 외부 사이트는 새 탭으로 연다. 메일은 메일 앱이 열리므로 그대로 */
  isExternal: boolean;
}

const FOOTER_LINKS: FooterLink[] = [
  { label: 'Email', href: `mailto:${siteConfig.author.email}`, Icon: MailIcon, isExternal: false },
  { label: 'GitHub', href: siteConfig.author.github, Icon: GitHubIcon, isExternal: true },
  { label: 'LinkedIn', href: siteConfig.author.linkedin, Icon: LinkedInIcon, isExternal: true },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-8 text-caption tracking-caption text-muted-foreground uppercase sm:flex-row sm:items-center sm:justify-between">
        {/* 모달(dialog)이 안에 들어가서 p 가 아니라 div (p 안에는 블록 요소를 넣을 수 없다) */}
        <div className="flex items-center gap-1">
          <p>© {siteConfig.author.englishName}</p>
          <PaoriEasterEgg />
        </div>
        <ul className="-ml-1.5 flex items-center gap-1 sm:-mr-1.5 sm:ml-0">
          {FOOTER_LINKS.map((link) => (
            <li key={link.label}>
              <FooterIconLink link={link} />
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}

function FooterIconLink({ link }: { link: FooterLink }) {
  const { label, href, Icon, isExternal } = link;
  return (
    <a
      href={href}
      aria-label={isExternal ? `${label} (새 탭에서 열림)` : label}
      title={label}
      {...(isExternal && { target: '_blank', rel: 'noopener noreferrer' })}
      className="flex size-8 items-center justify-center rounded-sm hover:bg-surface hover:text-foreground"
    >
      <Icon className="size-[18px]" />
    </a>
  );
}
