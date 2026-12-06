import React from 'react';
import { Pencil } from 'lucide-react';
import type { ContextualEditTarget } from '../../../shared/contextualMediaTypes';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';

interface DeveloperEditTriggerProps {
  target: ContextualEditTarget;
  className?: string;
  size?: 'xs' | 'sm';
  label?: string;
}

/**
 * Compact inline contextual edit trigger shown ONLY to an authenticated developer.
 * Renders nothing (`null`) for ordinary learners so learner UI stays 100% clean.
 */
export const DeveloperEditTrigger: React.FC<DeveloperEditTriggerProps> = ({
  target,
  className = '',
  size = 'sm',
  label,
}) => {
  const { isDeveloperAuthenticated, openItemEditor, getItemOverride } = useDeveloperMode();

  if (!isDeveloperAuthenticated) return null;

  const existing = getItemOverride(target.itemKey);
  const hasCustomMedia = Boolean(existing?.image || existing?.video || existing?.audio);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    openItemEditor(target);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={`Edit media for ${target.itemLabel}`}
      aria-label={`Edit media for ${target.itemLabel}`}
      className={`inline-flex items-center justify-center gap-1 rounded-lg border transition-all shadow-xs shrink-0 select-none ${
        hasCustomMedia
          ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
          : 'bg-white/95 text-slate-700 border-amber-300/90 hover:bg-amber-50 hover:text-amber-900 hover:border-amber-400'
      } ${
        size === 'xs' ? 'px-1.5 py-1 text-[11px] font-bold' : 'px-2 py-1 text-xs font-bold'
      } ${className}`}
    >
      <Pencil className={size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      {label ? <span>{label}</span> : null}
    </button>
  );
};
