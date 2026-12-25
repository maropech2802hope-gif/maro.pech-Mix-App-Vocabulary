import React from 'react';
import { Pencil } from 'lucide-react';
import { ThemePalette } from '../data/themes';
import { FolderPatternId } from '../types/vocab';

interface FolderCardButtonProps {
  name: string;
  tag: string;
  count: number;
  countLabel: string;
  accentColor: string;
  pattern: FolderPatternId;
  coverImageUrl?: string;
  isActive: boolean;
  palette: ThemePalette;
  onClick: () => void;
  onEdit?: () => void;
  draggable?: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: () => void;
}

function getPatternStyle(
  pattern: FolderPatternId,
  accent: string,
  tint: string,
  canvas: string
): React.CSSProperties {
  switch (pattern) {
    case 'stripes':
      return {
        backgroundColor: tint,
        backgroundImage: `repeating-linear-gradient(90deg, ${accent}22 0px, ${accent}22 10px, transparent 10px, transparent 20px)`,
      };
    case 'gingham':
      return {
        backgroundColor: canvas,
        backgroundImage: `repeating-linear-gradient(0deg, ${accent}1F 0px, ${accent}1F 10px, transparent 10px, transparent 20px), repeating-linear-gradient(90deg, ${accent}1F 0px, ${accent}1F 10px, transparent 10px, transparent 20px)`,
      };
    case 'dots':
      return {
        backgroundColor: tint,
        backgroundImage: `radial-gradient(${accent}33 2px, transparent 2px)`,
        backgroundSize: '12px 12px',
      };
    case 'waves':
      return {
        backgroundColor: canvas,
        backgroundImage: `repeating-linear-gradient(-45deg, ${accent}20 0px, ${accent}20 6px, transparent 6px, transparent 14px)`,
      };
    case 'solid':
    default:
      return { backgroundColor: tint };
  }
}

export const FolderCardButton: React.FC<FolderCardButtonProps> = ({
  name,
  tag,
  count,
  countLabel,
  accentColor,
  pattern,
  coverImageUrl,
  isActive,
  palette,
  onClick,
  onEdit,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const patternStyle = getPatternStyle(
    pattern,
    accentColor,
    palette.bgTintA,
    palette.bgCanvas
  );

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className="group relative flex w-full min-w-0 flex-col items-center text-center"
    >
      {/* Simple Clean Folder Silhouette filling equal grid column */}
      <div className="relative w-full">
        <button
          type="button"
          onClick={onClick}
          style={{
            borderColor: isActive ? palette.accent : palette.border,
          }}
          className={`relative block h-24 sm:h-[104px] lg:h-[106px] w-full rounded-2xl border overflow-hidden transition-transform cursor-pointer ${
            isActive
              ? '-translate-y-1 ring-2 ring-offset-2'
              : 'hover:-translate-y-0.5'
          }`}
        >
          {/* Top Folder Tab */}
          <div
            style={{ backgroundColor: accentColor }}
            className="h-3.5 w-14 rounded-br-lg opacity-90"
          />

          {/* Cover Body: Custom Image or Pattern synced with Appearance Palette */}
          <div
            style={coverImageUrl ? undefined : patternStyle}
            className="relative h-[calc(100%-14px)] w-full flex items-end p-2.5"
          >
            {coverImageUrl && (
              <img
                src={coverImageUrl}
                alt={name}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
            <span
              style={{ backgroundColor: palette.bgSurface, color: palette.inkPrimary }}
              className="relative z-10 max-w-full truncate rounded-md px-2 py-0.5 font-editorial text-xs font-semibold shadow-xs"
            >
              {name}
            </span>
          </div>
        </button>

        {onEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            aria-label={`Edit ${name}`}
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.border, color: palette.inkPrimary }}
            className="absolute -right-1.5 -top-1.5 flex h-7 w-7 items-center justify-center rounded-full border shadow-xs opacity-90 hover:opacity-100 cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Unboxed Metadata Below */}
      <div className="mt-2 w-full min-w-0 px-0.5">
        <div
          style={{ color: palette.inkMuted }}
          className="text-[10px] truncate"
        >
          {tag} · <span className="font-mono tabular-nums">{count} {countLabel}</span>
        </div>
      </div>
    </div>
  );
};
