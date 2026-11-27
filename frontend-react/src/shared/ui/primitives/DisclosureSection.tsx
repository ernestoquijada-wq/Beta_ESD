import React from 'react';

export interface DisclosureSectionProps {
  expanded: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Divulgación Progresiva animada a 60FPS mediante CSS Grid `0fr -> 1fr`
 * + `interpolate-size: allow-keywords` sin cortes ni layout thrashing.
 */
export const DisclosureSection: React.FC<DisclosureSectionProps> = ({
  expanded,
  id,
  className = '',
  children,
}) => {
  return (
    <div
      id={id}
      data-open={expanded ? 'true' : 'false'}
      aria-hidden={!expanded}
      className={`mwg-disclosure ${className}`.trim()}
    >
      <div className="mwg-disclosure-inner">
        <div className="pt-2">{children}</div>
      </div>
    </div>
  );
};
