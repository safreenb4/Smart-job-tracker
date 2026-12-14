import { useEffect, useState } from 'react';
import { getSafeAvatarUrl, getUserInitials } from '../types/jobtrack';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs rounded-lg',
  md: 'h-9 w-9 text-xs rounded-lg',
  lg: 'h-14 w-14 text-base rounded-xl',
  xl: 'h-20 w-20 text-xl rounded-xl',
};

export function UserAvatar({ name, avatarUrl, size = 'md' }: UserAvatarProps) {
  const safeSrc = getSafeAvatarUrl(avatarUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 border border-slate-200/90 object-cover shadow-xs dark:border-[#2D3648]`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} flex shrink-0 items-center justify-center bg-blue-600 font-semibold text-white shadow-xs`}
    >
      {getUserInitials(name)}
    </div>
  );
}
