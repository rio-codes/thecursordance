import { IconGitHub, IconKoFi, IconX } from './Icons';

interface SiteFooterProps {
  variant?: 'card' | 'clearing';
  lightStage?: boolean;
}

export function SiteFooter({
  variant = 'card',
  lightStage = false,
}: SiteFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer
      className={`site-footer site-footer--${variant} ${
        lightStage ? 'site-footer--light' : ''
      } ${variant === 'clearing' ? 'hud-interactive' : ''}`}
      aria-label="Links and license"
    >
      <nav className="site-footer-links" aria-label="Project and social links">
        <a
          className="site-footer-link"
          href="https://github.com/rio-codes/thecursordance"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub"
          title="GitHub"
        >
          <IconGitHub width={15} height={15} />
        </a>
        <a
          className="site-footer-link"
          href="https://ko-fi.com/lyricism__"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ko-fi"
          title="Ko-fi"
        >
          <IconKoFi width={15} height={15} />
        </a>
        <a
          className="site-footer-link"
          href="https://x.com/lyricism_0"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="X"
          title="X"
        >
          <IconX width={14} height={14} />
        </a>
      </nav>
      <span className="site-footer-sep" aria-hidden="true">·</span>
      <p className="site-footer-legal">
        ©{year} Grace & Lyri (Rio S.), licensed under{' '}
        <a
          className="site-footer-license"
          href="https://www.gnu.org/licenses/gpl-3.0.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          GPL-3.0
        </a>
        .
      </p>
    </footer>
  );
}
