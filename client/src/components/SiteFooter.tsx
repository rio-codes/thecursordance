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
        >
          <IconGitHub width={13} height={13} />
          <span>GitHub</span>
        </a>
        <a
          className="site-footer-link"
          href="https://ko-fi.com/lyricism__"
          target="_blank"
          rel="noopener noreferrer"
        >
          <IconKoFi width={13} height={13} />
          <span>Ko-fi</span>
        </a>
        <a
          className="site-footer-link"
          href="https://x.com/lyricism_0"
          target="_blank"
          rel="noopener noreferrer"
        >
          <IconX width={12} height={12} />
          <span>X</span>
        </a>
      </nav>
      <span className="site-footer-sep" aria-hidden="true">·</span>
      <p className="site-footer-legal">
        ©{year} Rio S., licensed under{' '}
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
