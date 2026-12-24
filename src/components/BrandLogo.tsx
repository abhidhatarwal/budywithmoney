import iconLight from '@/assets/icon-light.jpg';
import iconDark from '@/assets/icon-dark.jpg';
import splashPortrait from '@/assets/splash-portrait.jpg';
import splashLandscape from '@/assets/splash-landscape.jpg';
import { useAppearance } from '@/contexts/AppearanceContext';
import { cn } from '@/lib/utils';

export { iconLight, iconDark, splashPortrait, splashLandscape };

export function BrandLogo({
  className,
  alt = 'Ledgrly',
}: {
  className?: string;
  alt?: string;
}) {
  const { appIcon } = useAppearance();
  return (
    <img
      src={appIcon === 'dark' ? iconDark : iconLight}
      alt={alt}
      className={cn('object-cover select-none', className)}
    />
  );
}
